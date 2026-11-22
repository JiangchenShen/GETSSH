import { useId, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppLockStore } from '../../store/appLockStore';
import { useWorkspaceStore } from '../../store/workspaceStore';
import type { ToolboxDiagnosticStep, ToolboxOutput, ToolboxReport, ToolboxRequest, ToolboxTarget } from '../../types/toolbox';
import { settingButtonClass, settingFieldClass } from '../settings/SettingsControls';
import { toolboxAddress, useToolboxProxy, useToolboxTargets } from './toolboxTargets';

type InspectionKind = 'health' | 'logs' | 'diagnose' | 'snapshot';
type SnapshotSide = 'before' | 'after';
type LogFilter = { unit: string; minutes: 15 | 60 | 1440 };

const unitName = /^[A-Za-z0-9_][A-Za-z0-9_.:@-]{0,127}$/;
const defaultLogFilter: LogFilter = { unit: '', minutes: 60 };
const actionClass = `${settingButtonClass} border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary`;
const outputClass = 'm-0 max-h-72 min-w-0 overflow-auto rounded-md bg-surf-2 p-3 font-mono text-xs leading-relaxed text-ink';

const sectionNames: Record<string, [string, string]> = {
  disk: ['磁盘', 'Disk'], inodes: ['Inode', 'Inodes'], memory: ['内存', 'Memory'], load: ['负载', 'Load'],
  services: ['服务', 'Services'], ports: ['监听端口', 'Listening ports'], containers: ['容器镜像', 'Container images'],
  logs: ['服务日志', 'Service logs'],
};

const stageNames: Record<ToolboxDiagnosticStep['stage'], [string, string]> = {
  configuration: ['连接配置', 'Connection settings'], proxy: ['代理', 'Proxy'], dns: ['DNS 解析', 'DNS lookup'],
  tcp: ['TCP 连接', 'TCP connection'], handshake: ['SSH 握手', 'SSH handshake'], hostKey: ['主机密钥', 'Host key'],
  authentication: ['账户认证', 'Authentication'], ready: ['SSH 已就绪', 'SSH ready'],
};

const errorNames: Record<string, [string, string]> = {
  disconnected: ['请先连接这台主机。', 'Connect to this host first.'],
  target_unavailable: ['这台主机已变更或不可用。', 'This host changed or is unavailable.'],
  scope_changed: ['当前工作区已切换，请重新选择主机。', 'The workspace changed. Select a host again.'],
  workspace_unavailable: ['请先解锁当前工作区。', 'Unlock the current workspace first.'],
  busy: ['另一项运维操作正在运行。', 'Another operations tool is running.'],
  invalid_request: ['请检查主机和查询选项。', 'Check the host and query options.'],
  unauthorized: ['请在 GETSSH 主窗口运行此工具。', 'Run this tool in the main GETSSH window.'],
  timeout: ['查询超时。', 'The query timed out.'],
  internal_error: ['查询失败，请重试。', 'The query failed. Try again.'],
  cancelled: ['已取消。', 'Cancelled.'],
};

const sectionName = (id: string, zh: boolean) => sectionNames[id]?.[zh ? 0 : 1] ?? id;
const errorMessage = (error: string, zh: boolean) => errorNames[error]?.[zh ? 0 : 1] ?? error;
const noOutput = (zh: boolean) => zh ? '没有输出。' : 'No output.';

function inWorkspace(workspaceId: string) {
  const workspace = useWorkspaceStore.getState();
  return workspace.activeWorkspaceId === workspaceId && !workspace.isSwitching && !workspace.isVaultLocked
    && useAppLockStore.getState().state?.phase === 'ready';
}

function OutputDetails({ output, zh, filter = '' }: { output: ToolboxOutput; zh: boolean; filter?: string }) {
  const stdout = filter ? output.stdout.split('\n').filter(line => line.toLowerCase().includes(filter)).join('\n') : output.stdout;
  return (
    <div className="grid min-w-0 gap-2">
      {output.error && <p role="alert" className="break-words text-xs text-down">{errorMessage(output.error, zh)}</p>}
      {stdout && <pre className={outputClass} tabIndex={0} dir="ltr">{stdout}</pre>}
      {filter && output.stdout && !stdout && <p role="status" className="text-sm text-ink-3">{zh ? '没有匹配的日志行。' : 'No matching log lines.'}</p>}
      {output.stderr && <pre className={`${outputClass} text-down`} tabIndex={0} dir="ltr">{output.stderr}</pre>}
      {!output.stdout && !output.stderr && !output.error && <p className="text-sm text-ink-3">{noOutput(zh)}</p>}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3">
        {output.exitCode !== null && <span>{zh ? '退出码' : 'Exit code'} {output.exitCode}</span>}
        {output.truncated && <span>{zh ? '输出已截断' : 'Output truncated'}</span>}
      </div>
    </div>
  );
}

function InspectionReport({ report, workspaceId, kind, zh }: { report: ToolboxReport; workspaceId: string; kind: InspectionKind; zh: boolean }) {
  const [selected, setSelected] = useState(() => new Set(report.outputs.map(output => output.id)));
  const [preview, setPreview] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const stages = [...new Map(report.diagnostics?.map(step => [step.stage, step])).values()];
  const summary = kind === 'health';

  const prepareSummary = async () => {
    const sections = report.outputs.filter(output => selected.has(output.id));
    if (!sections.length || !inWorkspace(workspaceId)) return;
    const encoder = new TextEncoder();
    // Reserve space for all section headings, metadata, and truncation markers in the redaction request.
    const sectionBudget = Math.floor(110 * 1024 / sections.length);
    const text = [
      `# ${zh ? '主机巡检' : 'Host check'}`,
      `${report.target.name.replace(/[\r\n]+/g, ' ')} (${toolboxAddress(report.target)})`,
      new Date(report.at).toISOString(),
      ...sections.map(output => {
        const details = [output.error && errorMessage(output.error, zh), output.stdout, output.stderr,
          output.exitCode !== null && `${zh ? '退出码' : 'Exit code'} ${output.exitCode}`,
          output.truncated && (zh ? '输出已截断' : 'Output truncated')].filter(Boolean).join('\n');
        const indented = (details || noOutput(zh)).split('\n').map(line => `    ${line}`).join('\n');
        const bytes = encoder.encode(indented);
        const bounded = bytes.length > sectionBudget
          ? `${new TextDecoder().decode(bytes.subarray(0, sectionBudget))}\n    ${zh ? '[摘要已截断]' : '[Summary truncated]'}` : indented;
        return `## ${sectionName(output.id, zh)}\n\n${bounded}`;
      }),
    ].join('\n\n');
    setSharing(true);
    setFeedback('');
    setPreview(null);
    try {
      const result = await window.electronAPI.toolbox.redact(workspaceId, text);
      if (!inWorkspace(workspaceId)) return;
      if (result.ok && result.text) setPreview(result.text);
      else setFeedback(zh ? '无法生成脱敏预览。' : 'Could not prepare the redacted preview.');
    } catch {
      if (inWorkspace(workspaceId)) setFeedback(zh ? '无法生成脱敏预览。' : 'Could not prepare the redacted preview.');
    } finally {
      setSharing(false);
    }
  };

  const copySummary = async () => {
    if (!preview || !inWorkspace(workspaceId)) return;
    try {
      await navigator.clipboard.writeText(preview);
      setFeedback(zh ? '已复制摘要。' : 'Summary copied.');
    } catch {
      setFeedback(zh ? '复制失败。' : 'Could not copy the summary.');
    }
  };

  return (
    <div className="mt-4 grid min-w-0 gap-3">
      <p role="status" className="break-words text-xs text-ink-2"><span className="font-medium text-ink">{report.target.name}</span> · {toolboxAddress(report.target)} · <time dateTime={new Date(report.at).toISOString()}>{new Date(report.at).toLocaleString()}</time></p>
      {report.error && <p role="alert" className="break-words text-sm text-down">{errorMessage(report.error, zh)}</p>}
      {kind === 'logs' && report.outputs.some(output => output.stdout) && (
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-2">{zh ? '过滤已加载日志' : 'Filter loaded logs'}</span>
          <input type="search" value={logSearch} onChange={event => setLogSearch(event.target.value)} className={settingFieldClass} />
        </label>
      )}
      {stages.length > 0 && (
        <ol className="management-list grid gap-2 p-3">
          {stages.map(step => (
            <li key={step.stage} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs">
              <span className="font-medium text-ink">{stageNames[step.stage]?.[zh ? 0 : 1] ?? step.stage}</span>
              <span className={step.state === 'error' ? 'text-down' : 'text-ink-3'}>
                {step.state === 'ok' ? zh ? '通过' : 'OK' : step.state === 'error' ? zh ? '失败' : 'Failed' : zh ? '未完成' : 'Incomplete'}
              </span>
              {step.message && <span className="min-w-0 break-words text-ink-2">{step.message}</span>}
            </li>
          ))}
        </ol>
      )}
      {report.outputs.map(output => (
        <section key={output.id} className="management-list grid min-w-0 gap-2 p-3">
          <h3 className="text-sm font-medium text-ink">
            {summary ? (
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={selected.has(output.id)} disabled={sharing} onChange={event => {
                  const checked = event.target.checked;
                  setSelected(previous => {
                    const next = new Set(previous);
                    if (checked) next.add(output.id);
                    else next.delete(output.id);
                    return next;
                  });
                  setPreview(null);
                  setFeedback('');
                }} />
                {sectionName(output.id, zh)}
              </label>
            ) : sectionName(output.id, zh)}
          </h3>
          <OutputDetails output={output} zh={zh} filter={logSearch.trim().toLowerCase()} />
        </section>
      ))}
      {summary && report.outputs.length > 0 && (
        <div className="grid gap-2">
          <div>
            <button type="button" className={settingButtonClass} disabled={!selected.size || sharing} onClick={prepareSummary}>
              {zh ? '预览脱敏摘要' : 'Preview redacted summary'}
            </button>
          </div>
          {preview !== null && (
            <section className="management-list grid min-w-0 gap-2 p-3">
              <h3 className="text-sm font-medium text-ink">{zh ? '脱敏预览' : 'Redacted preview'}</h3>
              <pre tabIndex={0} dir="ltr" className={outputClass}>{preview}</pre>
              <div><button type="button" className={settingButtonClass} onClick={copySummary}>{zh ? '复制摘要' : 'Copy summary'}</button></div>
            </section>
          )}
          {feedback && <p role="status" className="text-sm text-ink-2">{feedback}</p>}
        </div>
      )}
    </div>
  );
}

function SnapshotComparison({ before, after, zh }: { before: ToolboxReport; after: ToolboxReport | null; zh: boolean }) {
  const ids = [...new Set([...before.outputs.map(output => output.id), ...(after?.outputs.map(output => output.id) ?? [])])];
  return (
    <div className="mt-4 grid min-w-0 gap-3">
      <p className="break-words text-xs text-ink-2"><span className="font-medium text-ink">{before.target.name}</span> · {toolboxAddress(before.target)}</p>
      <div role="status" className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        <span>{zh ? '变更前' : 'Before'} · {new Date(before.at).toLocaleString()}</span>
        {after && <span>{zh ? '变更后' : 'After'} · {new Date(after.at).toLocaleString()}</span>}
      </div>
      {ids.map(id => {
        const left = before.outputs.find(output => output.id === id);
        const right = after?.outputs.find(output => output.id === id);
        const comparable = left?.exitCode === 0 && right?.exitCode === 0 && !left.error && !right.error && !left.truncated && !right.truncated;
        const changed = comparable && left.stdout !== right.stdout;
        return (
          <details key={id} className="management-list min-w-0 p-3" open={!after || changed || !comparable}>
            <summary className="cursor-pointer text-sm text-ink">
              <span className="font-medium">{sectionName(id, zh)}</span>
              {after && <span className="ms-2 text-xs text-ink-3">
                {comparable ? changed ? zh ? '有变化' : 'Changed' : zh ? '无变化' : 'Unchanged' : zh ? '无法比较' : 'Unavailable'}
              </span>}
            </summary>
            <div className="mt-2 grid min-w-0 gap-3 sm:grid-cols-2">
              <div className="grid min-w-0 gap-2">
                <span className="text-xs text-ink-3">{zh ? '变更前' : 'Before'}</span>
                {left ? <OutputDetails output={left} zh={zh} /> : <p className="text-xs text-ink-3">{noOutput(zh)}</p>}
              </div>
              {after && <div className="grid min-w-0 gap-2">
                <span className="text-xs text-ink-3">{zh ? '变更后' : 'After'}</span>
                {right ? <OutputDetails output={right} zh={zh} /> : <p className="text-xs text-ink-3">{noOutput(zh)}</p>}
              </div>}
            </div>
          </details>
        );
      })}
    </div>
  );
}

function InspectionForm({ kind, workspaceId, targets }: { kind: InspectionKind; workspaceId: string; targets: ToolboxTarget[] }) {
  const { i18n } = useTranslation();
  const zh = i18n.language.startsWith('zh');
  const hostId = useId();
  const unitId = useId();
  const timeId = useId();
  const proxy = useToolboxProxy();
  const [selectedId, setSelectedId] = useState('');
  const [logFilters, setLogFilters] = useState(() => new Map<string, LogFilter>());
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<ToolboxReport | null>(null);
  const [before, setBefore] = useState<ToolboxReport | null>(null);
  const [after, setAfter] = useState<ToolboxReport | null>(null);
  const [error, setError] = useState('');
  const running = useRef(false);
  const target = targets.find(item => item.id === selectedId);
  const { unit, minutes } = logFilters.get(selectedId) ?? defaultLogFilter;
  const invalidUnit = unit !== '' && !unitName.test(unit);
  const address = target && toolboxAddress(target);
  const visibleReport = report?.target.id === selectedId && toolboxAddress(report.target) === address ? report : null;
  const baseline = before?.target.id === selectedId && toolboxAddress(before.target) === address ? before : null;

  const updateLogFilter = (patch: Partial<LogFilter>) => {
    setLogFilters(previous => new Map(previous).set(selectedId, { unit, minutes, ...patch }));
    setReport(null);
    setError('');
  };

  const run = async (side?: SnapshotSide) => {
    if (!target || running.current || !inWorkspace(workspaceId) || (kind === 'logs' && !unitName.test(unit))) return;
    running.current = true;
    setBusy(true);
    setError('');
    setReport(null);
    const operation: ToolboxRequest['operation'] = kind === 'logs' ? { kind, unit, minutes } : { kind };
    try {
      const result = await window.electronAPI.toolbox.request({ workspaceId, profileIds: [target.id], operation,
        ...(kind === 'diagnose' && proxy ? { proxy } : {}) });
      if (!inWorkspace(workspaceId)) return;
      const next = result.reports[0];
      if (!next) {
        setError(result.error ?? (result.status === 'cancelled' ? 'cancelled' : 'internal_error'));
        return;
      }
      if (kind !== 'snapshot') {
        setReport(next);
      } else if (next.error || !next.outputs.length) {
        setError(next.error ?? 'internal_error');
      } else if (side === 'before') {
        setBefore(next);
        setAfter(null);
      } else if (baseline && toolboxAddress(next.target) === toolboxAddress(baseline.target)) {
        setAfter(next);
      } else {
        setError('target_unavailable');
      }
    } catch {
      if (inWorkspace(workspaceId)) setError('internal_error');
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  return (
    <section aria-busy={busy} className="min-w-0">
      <form onSubmit={event => { event.preventDefault(); void run(kind === 'snapshot' ? 'before' : undefined); }} className="management-list grid min-w-0 gap-3 p-4">
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-2" htmlFor={hostId}>{zh ? '目标主机' : 'Target host'}</label>
          <select id={hostId} className={settingFieldClass} value={target?.id ?? ''} disabled={busy || !targets.length} required
            onChange={event => { setSelectedId(event.target.value); setReport(null); setBefore(null); setAfter(null); setError(''); }}>
            <option value="">{targets.length ? zh ? '选择一台主机' : 'Select a host' : zh ? '当前工作区没有 SSH 主机' : 'No SSH hosts in this workspace'}</option>
            {targets.map(item => <option key={item.id} value={item.id}>{item.name} · {toolboxAddress(item)}</option>)}
          </select>
        </div>
        {kind === 'logs' && (
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-2" htmlFor={unitId}>{zh ? 'systemd 服务单元' : 'Systemd unit'}</label>
              <input id={unitId} className={`${settingFieldClass} font-mono`} value={unit} placeholder="nginx.service" required maxLength={128} disabled={busy || !target}
                aria-invalid={invalidUnit || undefined} aria-describedby={invalidUnit ? `${unitId}-error` : undefined}
                onChange={event => updateLogFilter({ unit: event.target.value })} />
              {invalidUnit && <p id={`${unitId}-error`} className="mt-1 text-xs text-down">{zh ? '请输入有效的服务单元名称。' : 'Enter a valid systemd unit name.'}</p>}
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-ink-2" htmlFor={timeId}>{zh ? '时间范围' : 'Time range'}</label>
              <select id={timeId} className={settingFieldClass} value={minutes} disabled={busy || !target}
                onChange={event => updateLogFilter({ minutes: Number(event.target.value) as LogFilter['minutes'] })}>
                <option value={15}>{zh ? '最近 15 分钟' : 'Last 15 minutes'}</option>
                <option value={60}>{zh ? '最近 1 小时' : 'Last hour'}</option>
                <option value={1440}>{zh ? '最近 24 小时' : 'Last 24 hours'}</option>
              </select>
            </div>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <button type="submit" className={actionClass} disabled={busy || !target || (kind === 'logs' && !unitName.test(unit))}>
            {kind === 'snapshot' ? zh ? '采集变更前' : 'Capture before' : kind === 'logs' ? zh ? '查询日志' : 'Read logs' :
              kind === 'diagnose' ? zh ? '开始诊断' : 'Diagnose' : zh ? '开始巡检' : 'Run host check'}
          </button>
          {kind === 'snapshot' && (
            <button type="button" className={settingButtonClass} disabled={busy || !target || !baseline} onClick={() => void run('after')}>
              {zh ? '采集变更后' : 'Capture after'}
            </button>
          )}
          {busy && <p role="status" className="text-xs text-ink-3">{zh ? '查询中…' : 'Running…'}</p>}
        </div>
      </form>
      {error && <p role="alert" className="mt-3 break-words text-sm text-down">{errorMessage(error, zh)}</p>}
      {visibleReport && <InspectionReport key={`${selectedId}:${visibleReport.at}`} report={visibleReport} workspaceId={workspaceId} kind={kind} zh={zh} />}
      {baseline && <SnapshotComparison before={baseline} after={after} zh={zh} />}
    </section>
  );
}

function InspectionTool({ kind }: { kind: InspectionKind }) {
  const { workspaceId, targets } = useToolboxTargets();
  return <InspectionForm key={workspaceId} kind={kind} workspaceId={workspaceId} targets={targets} />;
}

export function HostCheck() { return <InspectionTool kind="health" />; }
export function ServiceLogs() { return <InspectionTool kind="logs" />; }
export function SshDiagnosis() { return <InspectionTool kind="diagnose" />; }
export function ChangeComparison() { return <InspectionTool kind="snapshot" />; }
