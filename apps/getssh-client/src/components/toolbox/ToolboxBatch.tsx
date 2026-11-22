import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Play, Square } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TOOLBOX_MAX_SCRIPT_BYTES, TOOLBOX_MAX_TARGETS, type ToolboxResponse, type ToolboxTarget } from '../../types/toolbox';
import { settingButtonClass, settingFieldClass } from '../settings/SettingsControls';
import { useSnippetStore } from './snippetStore';
import { toolboxAddress, useToolboxProxy, useToolboxTargets } from './toolboxTargets';

function groupPaths(targets: ToolboxTarget[]): string[] {
  const groups = new Set<string>();
  for (const { group } of targets) {
    const segments = group?.split('/') ?? [];
    segments.forEach((_, index) => groups.add(segments.slice(0, index + 1).join('/')));
  }
  return [...groups].sort((left, right) => left.localeCompare(right));
}

export function ToolboxBatch() {
  const { t, i18n } = useTranslation();
  const { workspaceId, targets } = useToolboxTargets();
  const proxy = useToolboxProxy();
  const snippets = useSnippetStore(state => state.snippets);
  const loadSnippets = useSnippetStore(state => state.load);
  const [mode, setMode] = useState<'host' | 'group'>('host');
  const [hostId, setHostId] = useState('');
  const [group, setGroup] = useState('');
  const [script, setScript] = useState('');
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [response, setResponse] = useState<ToolboxResponse | null>(null);
  const inFlight = useRef(false);
  const scopeId = useId();
  const targetId = useId();
  const scriptId = useId();
  const groups = groupPaths(targets);
  const selected = targets.filter(target => mode === 'host'
    ? target.id === hostId
    : group !== '' && (target.group === group || target.group?.startsWith(group + '/')));
  const tooMany = selected.length > TOOLBOX_MAX_TARGETS;
  const scriptTooLong = new TextEncoder().encode(script).byteLength > TOOLBOX_MAX_SCRIPT_BYTES;
  const errorMessage = (code: string) => t(`toolbox.errors.${code}`, { defaultValue: code });

  useEffect(() => { void loadSnippets(); }, [loadSnippets]);

  const execute = async (event: FormEvent) => {
    event.preventDefault();
    if (inFlight.current || !selected.length || !script.trim() || scriptTooLong || tooMany) return;
    inFlight.current = true;
    setResponse(null);
    setRunning(true);
    try {
      const result = await window.electronAPI.toolbox.request({
        workspaceId,
        profileIds: selected.map(target => target.id),
        operation: { kind: 'run', script },
        language: i18n.language.startsWith('zh') ? 'zh-CN' : 'en-US',
        proxy,
      });
      setResponse(result);
    } catch {
      setResponse({ status: 'error', reports: [] });
    } finally {
      inFlight.current = false;
      setRunning(false);
      setStopping(false);
    }
  };

  const stop = async () => {
    setStopping(true);
    try {
      if (!await window.electronAPI.toolbox.cancel(workspaceId)) setStopping(false);
    } catch {
      setStopping(false);
    }
  };

  return (
    <section aria-label={t('toolbox.batch.title')}>
      <form className="management-list grid gap-4 p-4" onSubmit={execute}>
        <fieldset className="grid min-w-0 gap-4 disabled:opacity-75 sm:grid-cols-2" disabled={running}>
          <div>
            <label htmlFor={scopeId} className="mb-1 block text-sm font-medium">{t('toolbox.batch.scope')}</label>
            <select id={scopeId} className={settingFieldClass} value={mode}
              onChange={event => setMode(event.target.value === 'group' ? 'group' : 'host')}>
              <option value="host">{t('toolbox.batch.singleHost')}</option>
              <option value="group">{t('toolbox.batch.group')}</option>
            </select>
          </div>
          <div>
            <label htmlFor={targetId} className="mb-1 block text-sm font-medium">{t(mode === 'host' ? 'toolbox.batch.singleHost' : 'toolbox.batch.group')}</label>
            {mode === 'host' ? (
              <select id={targetId} className={settingFieldClass} value={hostId} onChange={event => setHostId(event.target.value)}>
                <option value="">{t('toolbox.batch.chooseHost')}</option>
                {targets.map(target => <option key={target.id} value={target.id}>{target.name} · {toolboxAddress(target)}</option>)}
              </select>
            ) : (
              <select id={targetId} className={settingFieldClass} value={group} onChange={event => setGroup(event.target.value)}>
                <option value="">{t('toolbox.batch.chooseGroup')}</option>
                {groups.map(path => <option key={path} value={path}>{path}</option>)}
              </select>
            )}
          </div>
        </fieldset>

        {selected.length > 0 && (
          <details className="rounded-md border border-line-soft px-3 py-2 text-xs text-ink-2">
            <summary className="cursor-pointer font-medium">{t('toolbox.batch.selected', { count: selected.length })}</summary>
            <ul className="mt-2 grid max-h-36 gap-2 overflow-y-auto">
              {selected.map(target => <li key={target.id} className="flex flex-wrap gap-x-3">
                <span>{target.name}</span><code className="break-all text-ink-3">{toolboxAddress(target)}</code>
              </li>)}
            </ul>
          </details>
        )}

        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor={scriptId} className="text-sm font-medium">{t('toolbox.snippets.code')}</label>
            {snippets.length > 0 && (
              <select aria-label={t('toolbox.batch.loadSnippet')} disabled={running}
                className={`${settingFieldClass} w-auto max-w-full`} value="" onChange={event => {
                  const snippet = snippets.find(item => item.id === event.target.value);
                  if (snippet) setScript(snippet.code.replace(/\r\n?/g, '\n'));
                }}>
                <option value="">{t('toolbox.batch.loadSnippet')}</option>
                {snippets.map(snippet => <option key={snippet.id} value={snippet.id}>{snippet.name}</option>)}
              </select>
            )}
          </div>
          <textarea id={scriptId} className={`${settingFieldClass} resize-y font-mono`} rows={7} spellCheck={false}
            value={script} disabled={running} onChange={event => setScript(event.target.value)} />
        </div>

        {tooMany && <p role="alert" className="text-xs text-down">{t('toolbox.batch.tooMany', { count: TOOLBOX_MAX_TARGETS })}</p>}
        {scriptTooLong && <p role="alert" className="text-xs text-down">{t('toolbox.batch.scriptTooLong', { count: TOOLBOX_MAX_SCRIPT_BYTES / 1024 })}</p>}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-3">{t('toolbox.batch.confirmHint')}</p>
          {running ? (
            <button type="button" className={settingButtonClass} disabled={stopping} onClick={() => void stop()}>
              <Square size={13} aria-hidden="true" />{t(stopping ? 'toolbox.batch.stopping' : 'toolbox.batch.stop')}
            </button>
          ) : (
            <button type="submit" className={`${settingButtonClass} border-primary/30 text-primary`}
              disabled={!selected.length || !script.trim() || scriptTooLong || tooMany}>
              <Play size={14} aria-hidden="true" />{t('toolbox.batch.execute')}
            </button>
          )}
        </div>
      </form>

      {running && <p role="status" className="mt-4 text-sm text-ink-2">{t('toolbox.batch.running')}</p>}
      {response && (
        <div className="mt-5 space-y-3">
          {response.status === 'cancelled' && <p role="status" className="text-sm text-ink-2">
            {t(response.reports.length ? 'toolbox.batch.dispatchStopped' : 'toolbox.batch.cancelled')}
          </p>}
          {response.status === 'error' && <p role="alert" className="text-sm text-down">{response.error ? errorMessage(response.error) : t('toolbox.batch.failed')}</p>}
          {response.reports.length > 0 && <h2 className="text-base font-semibold">{t('toolbox.batch.results')}</h2>}
          {response.reports.map(({ target, outputs, error }) => (
            <article key={target.id} className="management-card space-y-3 p-4">
              <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <h3 className="text-sm font-semibold">{target.name}</h3><code className="min-w-0 break-all text-xs text-ink-3">{toolboxAddress(target)}</code>
              </header>
              {error && <p className="break-words text-sm text-down">{errorMessage(error)}</p>}
              {outputs.map(output => <div key={output.id} className="space-y-2">
                <p className="text-xs text-ink-2">{output.exitCode === null ? t('toolbox.batch.noExit') : t('toolbox.batch.exitCode', { code: output.exitCode })}</p>
                {output.error && <p className="break-words text-sm text-down">{output.error}</p>}
                {output.stdout && <pre tabIndex={0} aria-label="stdout" className="max-h-64 overflow-auto rounded-md bg-surf-2 p-3 font-mono text-xs">{output.stdout}</pre>}
                {output.stderr && <pre tabIndex={0} aria-label="stderr" className="max-h-64 overflow-auto rounded-md bg-down/10 p-3 font-mono text-xs">{output.stderr}</pre>}
                {output.truncated && <p className="text-xs text-warn">{t('toolbox.batch.truncated')}</p>}
                {!output.stdout && !output.stderr && !output.error && <p className="text-xs text-ink-3">{t('toolbox.batch.noOutput')}</p>}
              </div>)}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
