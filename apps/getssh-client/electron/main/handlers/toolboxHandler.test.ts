import { EventEmitter } from 'node:events';
import type { IpcMain } from 'electron';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Client } from 'ssh2';

const mocks = vi.hoisted(() => ({
  ready: true,
  workspace: 'default',
  switchListeners: new Set<() => void>(),
  showMessageBox: vi.fn(),
  profiles: vi.fn(),
  run: vi.fn(),
  redact: vi.fn(),
}));

vi.mock('electron', () => ({ dialog: { showMessageBox: mocks.showMessageBox } }));
vi.mock('../security/appLock', () => ({
  appLock: { isReady: () => mocks.ready, onLock: () => undefined },
}));
vi.mock('../services/DatabaseManager', () => ({
  DatabaseManager: { isWorkspaceOpen: () => true, getProfiles: mocks.profiles },
}));
vi.mock('../services/OceanSentinel', () => ({ OceanSentinel: { sanitize: mocks.redact } }));
vi.mock('../services/toolboxExec', () => ({ runToolboxExec: mocks.run }));
vi.mock('../windowRegistry', () => ({
  isMainWebContents: (window: { id: number }) => window.id === 1,
  getMainWindow: () => ({ isVisible: () => true }),
}));
vi.mock('./workspaceHandler', () => ({
  getActiveWorkspaceId: () => mocks.workspace,
  isWorkspaceSwitching: () => false,
  onWorkspaceSwitch: (listener: () => void) => {
    mocks.switchListeners.add(listener);
    return () => mocks.switchListeners.delete(listener);
  },
}));

import { registerToolboxHandlers } from './toolboxHandler';

const handlers = new Map<string, (event: unknown, ...args: unknown[]) => any>();
const mainFrame = { sender: Object.assign(new EventEmitter(), { id: 1 }), senderFrame: { parent: null } };
const profiles = [
  { id: 'first', alias: 'Web', host: 'web.test', port: 22 },
  { id: 'second', alias: 'Worker', host: 'worker.test', port: 2222 },
].map(profile => ({ ...profile, workspace_id: 'default', username: 'test', protocol: 'ssh', group: 'Apps', strictHostKeyChecking: true }));
const connect = vi.fn();
const findConnection = vi.fn();
const close = vi.fn();
const client = {} as Client;

function call(channel: string, request: unknown, event = mainFrame): any {
  const handler = handlers.get(channel);
  if (!handler) throw new Error(`Missing handler ${channel}`);
  return handler(event, request);
}

const workspaceId = 'default';
const script = 'printf "%s\\n" "health"\nprintf "%s\\n" "complete"';
const batch = { workspaceId, profileIds: ['first', 'second'], operation: { kind: 'run', script } };

beforeEach(() => {
  vi.resetAllMocks();
  handlers.clear();
  mocks.switchListeners.clear();
  mocks.ready = true;
  mocks.workspace = 'default';
  mocks.profiles.mockReturnValue(profiles);
  mocks.run.mockResolvedValue({ stdout: 'ok', stderr: '', exitCode: 0, truncated: false });
  connect.mockResolvedValue({ client, close });
  registerToolboxHandlers({ handle: (name: string, handler: (event: unknown, ...args: unknown[]) => any) => handlers.set(name, handler) } as unknown as IpcMain, {
    findConnection, connect,
  });
});

describe('toolbox request boundaries', () => {
  it('requires the main top-level frame and the open active workspace', async () => {
    expect(await call('toolbox:request', batch, { ...mainFrame, senderFrame: { parent: {} } } as unknown as typeof mainFrame))
      .toMatchObject({ error: 'unauthorized' });
    expect(await call('toolbox:request', { ...batch, workspaceId: 'other' })).toMatchObject({ error: 'workspace_unavailable' });
    mocks.ready = false;
    expect(await call('toolbox:request', batch)).toMatchObject({ error: 'workspace_unavailable' });
    expect(mocks.showMessageBox).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it('rejects unsaved targets and validates built-in query arguments before connecting', async () => {
    expect(await call('toolbox:request', { ...batch, profileIds: ['unlisted'] })).toMatchObject({ error: 'target_unavailable' });
    expect(await call('toolbox:request', {
      workspaceId, profileIds: ['first'], operation: { kind: 'logs', unit: "app.service'; printf unsafe", minutes: 60 },
    })).toMatchObject({ error: 'invalid_request' });
    expect(mocks.run).not.toHaveBeenCalled();
    expect(connect).not.toHaveBeenCalled();
  });

  it('uses only live connections for inspection and runs the bounded journal query', async () => {
    const request = { workspaceId, profileIds: ['first'], operation: { kind: 'logs', unit: 'app@current.service', minutes: 60 } };
    expect(await call('toolbox:request', request)).toMatchObject({ reports: [{ error: 'disconnected' }] });
    findConnection.mockReturnValue(client);
    expect(await call('toolbox:request', request)).toMatchObject({ reports: [{ outputs: [{ id: 'logs', stdout: 'ok' }] }] });
    expect(mocks.run).toHaveBeenCalledWith(client, "LC_ALL=C journalctl --no-pager --lines=200 --output=short-iso --unit='app@current.service' --since='60 minutes ago'", expect.any(AbortSignal));
    expect(connect).not.toHaveBeenCalled();
  });

  it('binds batch execution to a native confirmation of the exact saved targets and script', async () => {
    mocks.showMessageBox.mockResolvedValueOnce({ response: 0 }).mockResolvedValueOnce({ response: 1 });
    expect(await call('toolbox:request', batch)).toEqual({ status: 'cancelled', reports: [] });
    expect(connect).not.toHaveBeenCalled();
    expect(await call('toolbox:request', batch)).toMatchObject({
      status: 'completed',
      reports: [{ target: { id: 'first' }, outputs: [{ stdout: 'ok' }] }, { target: { id: 'second' }, outputs: [{ stdout: 'ok' }] }],
    });
    expect(mocks.showMessageBox.mock.calls[1]?.[1]).toMatchObject({
      cancelId: 0, defaultId: 0, detail: `Hosts\nWeb  ·  test@web.test:22\nWorker  ·  test@worker.test:2222\n\nScript\n${script}`,
    });
    expect(mocks.run.mock.calls.map(call => call[1])).toEqual([script, script]);
    expect(close).toHaveBeenCalledTimes(2);
  });

  it('revokes approval on a workspace switch even when the same workspace is active again', async () => {
    mocks.showMessageBox.mockImplementationOnce(async () => {
      for (const listener of mocks.switchListeners) listener();
      return { response: 1 };
    });
    expect(await call('toolbox:request', batch)).toMatchObject({ error: 'scope_changed', reports: [] });
    expect(connect).not.toHaveBeenCalled();
    expect(mocks.switchListeners.size).toBe(0);
  });

  it('skips a saved target whose endpoint changed while the approval was open', async () => {
    mocks.showMessageBox.mockImplementationOnce(async () => {
      mocks.profiles.mockReturnValue([profiles[0], { ...profiles[1], host: 'updated.test' }]);
      return { response: 1 };
    });
    expect(await call('toolbox:request', batch)).toMatchObject({
      status: 'completed',
      reports: [{ target: { id: 'first' }, outputs: [{ stdout: 'ok' }] }, { target: { id: 'second' }, error: 'target_unavailable' }],
    });
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it('stops a running batch without dispatching to the remaining saved targets', async () => {
    mocks.showMessageBox.mockResolvedValueOnce({ response: 1 });
    mocks.run.mockImplementationOnce((_client, _script, signal: AbortSignal) => new Promise(resolve => {
      signal.addEventListener('abort', () => resolve({
        stdout: 'partial', stderr: '', exitCode: null, truncated: false, error: 'SSH command cancelled',
      }), { once: true });
    }));
    const job = call('toolbox:request', batch);
    await vi.waitFor(() => expect(mocks.run).toHaveBeenCalledTimes(1));
    expect(call('toolbox:cancel', 'another-workspace')).toBe(false);
    expect(call('toolbox:cancel', workspaceId)).toBe(true);
    expect(await job).toMatchObject({ status: 'cancelled', reports: [{ target: { id: 'first' }, outputs: [{ stdout: 'partial' }] }] });
    expect(connect).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });
});
