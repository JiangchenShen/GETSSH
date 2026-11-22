import { dialog, type IpcMain, type IpcMainInvokeEvent, type WebContents } from 'electron';
import { isIP } from 'node:net';
import type { Client } from 'ssh2';
import {
  TOOLBOX_MAX_SCRIPT_BYTES,
  TOOLBOX_MAX_TARGETS,
  type ToolboxDiagnosticStep,
  type ToolboxOperation,
  type ToolboxProxy,
  type ToolboxReport,
  type ToolboxRequest,
  type ToolboxResponse,
  type ToolboxTarget,
} from '../../../src/types/toolbox';
import { appLock } from '../security/appLock';
import { DatabaseManager } from '../services/DatabaseManager';
import { OceanSentinel } from '../services/OceanSentinel';
import { runToolboxExec } from '../services/toolboxExec';
import { isValidWorkspaceId } from '../utils/workspaceId';
import { getMainWindow, isMainWebContents } from '../windowRegistry';
import { getActiveWorkspaceId, isWorkspaceSwitching, onWorkspaceSwitch } from './workspaceHandler';

const JOB_TIMEOUT_MS = 5 * 60_000;
const SUMMARY_MAX_BYTES = 128 * 1024;
const JOURNAL_UNIT = /^[A-Za-z0-9_][A-Za-z0-9_.:@-]{0,127}$/;
// Preserve the script exactly and exclude characters which can conceal or reorder text in the dialog.
const HIDDEN_SCRIPT_CHARS = /[\x00-\x08\x0b-\x1f\x7f-\x9f\p{Cf}]/u;

interface ToolboxTransport {
  findConnection(target: ToolboxTarget, workspaceId: string): Client | undefined;
  connect(
    target: ToolboxTarget,
    workspaceId: string,
    invoker: WebContents,
    signal: AbortSignal,
    trace: (step: ToolboxDiagnosticStep) => void,
    proxy?: ToolboxProxy,
  ): Promise<{ client: Client; close(): void }>;
}

interface ToolboxJob {
  sender: WebContents;
  workspaceId: string;
  controller: AbortController;
}

function isMainFrame(event: IpcMainInvokeEvent): boolean {
  return event.senderFrame?.parent === null && isMainWebContents(event.sender);
}

function workspaceIsAvailable(workspaceId: string): boolean {
  return appLock.isReady() && !isWorkspaceSwitching()
    && getActiveWorkspaceId() === workspaceId && DatabaseManager.isWorkspaceOpen(workspaceId);
}

function isProxy(value: unknown): value is ToolboxProxy {
  if (!value || typeof value !== 'object') return false;
  const proxy = value as Partial<ToolboxProxy>;
  return (proxy.type === 'http' || proxy.type === 'socks5')
    && typeof proxy.port === 'number' && Number.isInteger(proxy.port) && proxy.port > 0 && proxy.port <= 65535
    && typeof proxy.host === 'string' && proxy.host.length <= 253
    && (Boolean(isIP(proxy.host)) || /^[a-z0-9][a-z0-9._-]*$/i.test(proxy.host));
}

function isOperation(value: unknown): value is ToolboxOperation {
  if (!value || typeof value !== 'object') return false;
  const operation = value as ToolboxOperation;
  switch (operation.kind) {
    case 'health':
    case 'snapshot':
    case 'diagnose':
      return true;
    case 'logs':
      return typeof operation.unit === 'string' && JOURNAL_UNIT.test(operation.unit)
        && (operation.minutes === 15 || operation.minutes === 60 || operation.minutes === 1440);
    case 'run':
      return typeof operation.script === 'string' && Boolean(operation.script.trim())
        && Buffer.byteLength(operation.script) <= TOOLBOX_MAX_SCRIPT_BYTES
        && !HIDDEN_SCRIPT_CHARS.test(operation.script);
    default:
      return false;
  }
}

function isRequest(value: unknown): value is ToolboxRequest {
  if (!value || typeof value !== 'object') return false;
  const request = value as Partial<ToolboxRequest>;
  if (!isValidWorkspaceId(request.workspaceId) || !isOperation(request.operation)) return false;
  const { profileIds, operation, proxy } = request;
  return Array.isArray(profileIds) && profileIds.length > 0
    && profileIds.length <= (operation.kind === 'run' ? TOOLBOX_MAX_TARGETS : 1)
    && profileIds.every(id => typeof id === 'string' && id.length > 0 && id.length <= 256 && !id.includes('\0'))
    && new Set(profileIds).size === profileIds.length
    && (proxy === undefined || ((operation.kind === 'run' || operation.kind === 'diagnose') && isProxy(proxy)));
}

function readTargets(workspaceId: string): Map<string, ToolboxTarget> {
  const targets = new Map<string, ToolboxTarget>();
  for (const profile of DatabaseManager.getProfiles(workspaceId)) {
    if ((profile.protocol !== 'ssh' && profile.protocol !== 'auto') || profile.workspace_id !== workspaceId) continue;
    targets.set(profile.id, {
      id: profile.id,
      host: profile.host,
      port: profile.port,
      username: profile.username,
      name: profile.alias || profile.host,
      group: profile.group || undefined,
      strictHostKeyChecking: profile.strictHostKeyChecking,
    });
  }
  return targets;
}

function isSameTarget(expected: ToolboxTarget, actual: ToolboxTarget | undefined): boolean {
  return actual?.id === expected.id && actual.host === expected.host && actual.port === expected.port
    && actual.username === expected.username && actual.name === expected.name && actual.group === expected.group
    && actual.strictHostKeyChecking === expected.strictHostKeyChecking;
}

const healthCommands: ReadonlyArray<readonly [string, string]> = [
  ['disk', 'LC_ALL=C df -P'],
  ['inodes', 'LC_ALL=C df -Pi'],
  ['memory', 'LC_ALL=C free -m'],
  ['load', 'LC_ALL=C uptime'],
  ['services', 'LC_ALL=C systemctl --failed --no-pager --no-legend --plain'],
];

function sortedSnapshot(command: string, columns?: string): string {
  // Capture the command's own exit status before sorting a successful snapshot.
  const output = columns ? ` | awk '${columns}'` : '';
  return `values=$(${command}) || exit $?; if [ -n "$values" ]; then printf '%s\\n' "$values"${output} | LC_ALL=C sort -u; fi`;
}

const snapshotCommands: ReadonlyArray<readonly [string, string]> = [
  ['services', sortedSnapshot('LC_ALL=C systemctl list-units --type=service --all --no-pager --no-legend --plain', 'NF >= 4 {print $1, $2, $3, $4}')],
  ['ports', sortedSnapshot('LC_ALL=C ss -H -lntu', 'NF >= 5 {print $1, $5}')],
  ['containers', sortedSnapshot("LC_ALL=C docker ps --format '{{.Names}}\t{{.Image}}\t{{.State}}'")],
];

function commandsFor(operation: ToolboxOperation): ReadonlyArray<readonly [string, string]> {
  switch (operation.kind) {
    case 'health': return healthCommands;
    case 'snapshot': return snapshotCommands;
    case 'logs': return [['logs', `LC_ALL=C journalctl --no-pager --lines=200 --output=short-iso --unit='${operation.unit}' --since='${operation.minutes} minutes ago'`]];
    case 'run': return [['script', operation.script]];
    case 'diagnose': return [];
  }
}

function oneLine(text: string): string {
  return text.replace(/[\x00-\x1f\x7f-\x9f\u2028\u2029\p{Cf}]/gu, ' ');
}

async function confirmBatch(
  request: ToolboxRequest,
  script: string,
  targets: ToolboxTarget[],
  signal: AbortSignal,
): Promise<boolean> {
  const win = getMainWindow();
  if (!win || !win.isVisible() || signal.aborted) return false;
  const zh = request.language === 'zh-CN';
  const addresses = targets.map(({ name, username, host, port }) => {
    const displayHost = host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
    const address = `${username}@${displayHost}:${port}`;
    return oneLine(`${name}  ·  ${address}`);
  });
  const route = request.proxy ? `\n\n${zh ? '代理' : 'Proxy'}\n${request.proxy.type} ${request.proxy.host}:${request.proxy.port}` : '';
  const { response } = await dialog.showMessageBox(win, {
    type: 'warning',
    message: zh ? `在 ${targets.length} 台主机上执行脚本？` : `Run this script on ${targets.length} ${targets.length === 1 ? 'host' : 'hosts'}?`,
    detail: `${zh ? '主机' : 'Hosts'}\n${addresses.join('\n')}${route}\n\n${zh ? '脚本' : 'Script'}\n${script}`,
    buttons: zh ? ['取消', '执行'] : ['Cancel', 'Run'],
    defaultId: 0,
    cancelId: 0,
    noLink: true,
    signal,
  });
  return response === 1 && !signal.aborted;
}

function failed(error: string, reports: ToolboxReport[] = []): ToolboxResponse {
  return { status: 'error', reports, error };
}

function reportError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return oneLine(message).slice(0, 1024);
}

export function registerToolboxHandlers(ipcMain: IpcMain, transport: ToolboxTransport) {
  let activeJob: ToolboxJob | null = null;
  appLock.onLock(() => activeJob?.controller.abort('scope_changed'));

  ipcMain.handle('toolbox:request', async (event, raw: unknown): Promise<ToolboxResponse> => {
    if (!isMainFrame(event)) return failed('unauthorized');
    if (!isRequest(raw)) return failed('invalid_request');
    const { workspaceId, profileIds, operation, proxy } = raw;
    if (activeJob) return failed('busy');
    if (!workspaceIsAvailable(workspaceId)) return failed('workspace_unavailable');

    const controller = new AbortController();
    const { signal } = controller;
    const abort = () => controller.abort('scope_changed');
    const destinationStillVisible = () => isMainFrame(event) && workspaceIsAvailable(workspaceId);
    const authorized = () => !signal.aborted && destinationStillVisible();
    const onNavigation = (details: { isMainFrame: boolean }) => {
      if (details.isMainFrame) abort();
    };
    activeJob = { sender: event.sender, workspaceId, controller };
    const unsubscribe = onWorkspaceSwitch(abort);
    event.sender.once('destroyed', abort);
    event.sender.once('render-process-gone', abort);
    event.sender.on('did-start-navigation', onNavigation);
    const deadline = setTimeout(() => controller.abort('timeout'), JOB_TIMEOUT_MS);
    deadline.unref();
    const reports: ToolboxReport[] = [];
    const abortedReply = (): ToolboxResponse => {
      if (signal.reason === 'scope_changed' || !destinationStillVisible()) return failed('scope_changed');
      if (signal.reason === 'timeout') return failed('timeout', reports);
      return { status: 'cancelled', reports };
    };

    try {
      const stored = readTargets(workspaceId);
      const targets: ToolboxTarget[] = [];
      for (const id of profileIds) {
        const target = stored.get(id);
        if (!target) return failed('target_unavailable');
        targets.push(target);
      }
      if (operation.kind === 'run' && !await confirmBatch(raw, operation.script, targets, signal)) {
        return abortedReply();
      }

      // Serial connections keep all host-key prompts in view, one approved target at a time.
      for (const target of targets) {
        if (!authorized()) return abortedReply();
        const report: ToolboxReport = { target, at: Date.now(), outputs: [] };
        reports.push(report);
        if (!isSameTarget(target, readTargets(workspaceId).get(target.id))) {
          report.error = 'target_unavailable';
          continue;
        }
        let opened: Awaited<ReturnType<ToolboxTransport['connect']>> | undefined;
        try {
          if (operation.kind === 'diagnose') report.diagnostics = [];
          if (operation.kind === 'run' || operation.kind === 'diagnose') {
            opened = await transport.connect(
              target, workspaceId, event.sender, signal, step => report.diagnostics?.push(step), proxy,
            );
          }
          if (!authorized()) return abortedReply();
          if (operation.kind === 'diagnose') continue;
          if (opened && !isSameTarget(target, readTargets(workspaceId).get(target.id))) {
            report.error = 'target_unavailable';
            continue;
          }
          const client = opened?.client ?? transport.findConnection(target, workspaceId);
          if (!client) {
            report.error = 'disconnected';
            continue;
          }
          for (const [id, command] of commandsFor(operation)) {
            if (!authorized()) return abortedReply();
            report.outputs.push({ id, ...await runToolboxExec(client, command, signal) });
          }
        } catch (error) {
          report.error = reportError(error);
        } finally {
          opened?.close();
        }
      }
      return authorized() ? { status: 'completed', reports } : abortedReply();
    } catch {
      return signal.aborted ? abortedReply() : failed('internal_error', reports);
    } finally {
      clearTimeout(deadline);
      unsubscribe();
      event.sender.removeListener('destroyed', abort);
      event.sender.removeListener('render-process-gone', abort);
      event.sender.removeListener('did-start-navigation', onNavigation);
      activeJob = null;
    }
  });

  ipcMain.handle('toolbox:cancel', (event, workspaceId: unknown): boolean => {
    if (!activeJob || !isMainFrame(event) || activeJob.sender !== event.sender || activeJob.workspaceId !== workspaceId) return false;
    activeJob.controller.abort('cancelled');
    return true;
  });

  ipcMain.handle('toolbox:redact', (event, workspaceId: unknown, text: unknown) => {
    if (!isMainFrame(event) || !isValidWorkspaceId(workspaceId)
      || typeof text !== 'string' || Buffer.byteLength(text) > SUMMARY_MAX_BYTES
      || !workspaceIsAvailable(workspaceId)) return { ok: false };
    try {
      return { ok: true, text: OceanSentinel.sanitize(text).cleanText };
    } catch {
      return { ok: false };
    }
  });
}
