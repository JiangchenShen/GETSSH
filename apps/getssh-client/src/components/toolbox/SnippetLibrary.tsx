import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Copy, Plus, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppLockStore } from '../../store/appLockStore';
import { useAppStore } from '../../store/appStore';
import { settingButtonClass, settingDangerButtonClass, settingFieldClass } from '../settings/SettingsControls';
import { useSnippetStore, type Snippet } from './snippetStore';

const primaryButtonClass = `${settingButtonClass} border-primary/30 bg-primary/10 text-primary hover:bg-primary/20 hover:text-primary`;

export function SnippetLibrary() {
  const { t } = useTranslation();
  const titleId = useId();
  const nameId = useId();
  const codeId = useId();
  const phase = useAppLockStore(state => state.state?.phase);
  const { snippets, status, saving, load, update } = useSnippetStore();
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<Snippet | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const invoker = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (phase === 'ready' && status === 'idle') void load();
  }, [phase, status, load]);

  const filter = query.trim().toLowerCase();
  const results = filter ? snippets.filter(snippet =>
    snippet.name.toLowerCase().includes(filter) || snippet.code.toLowerCase().includes(filter)) : snippets;

  const notify = (key: string, type: 'success' | 'error') =>
    useAppStore.getState().addToast(t(key), type);

  const restoreFocus = () => {
    const button = invoker.current;
    requestAnimationFrame(() => (button?.isConnected ? button : addButton.current)?.focus());
  };

  const closeEditor = () => {
    setDraft(null);
    restoreFocus();
  };

  const closeDeletion = () => {
    setDeleteId(null);
    restoreFocus();
  };

  const copy = async (code: string) => {
    if (useAppLockStore.getState().state?.phase !== 'ready') return;
    try {
      await navigator.clipboard.writeText(code);
      notify('toolbox.snippets.copied', 'success');
    } catch {
      notify('toolbox.snippets.copyError', 'error');
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft?.name.trim() || !draft.code.trim()) return;
    const saved = { ...draft, name: draft.name.trim() };
    const ok = await update(previous => previous.some(snippet => snippet.id === saved.id)
      ? previous.map(snippet => snippet.id === saved.id ? saved : snippet)
      : [saved, ...previous]);
    if (ok) {
      setQuery('');
      closeEditor();
    } else {
      notify('toolbox.snippets.saveError', 'error');
    }
  };

  const remove = async (id: string) => {
    const ok = await update(previous => previous.filter(snippet => snippet.id !== id));
    if (ok) closeDeletion();
    else notify('toolbox.snippets.deleteError', 'error');
  };

  if (phase !== 'ready') return null;

  return (
    <section aria-labelledby={titleId} className="min-w-0">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 id={titleId} className="text-lg font-semibold text-ink">{t('toolbox.snippets.title')}</h2>
          <p className="mt-1 text-sm text-ink-2">{t('toolbox.snippets.description')}</p>
        </div>
        <button ref={addButton} type="button" className={primaryButtonClass} disabled={status !== 'ready' || saving || !!draft || !!deleteId}
          onClick={event => {
            invoker.current = event.currentTarget;
            setDraft({ id: crypto.randomUUID(), name: '', code: '' });
          }}>
          <Plus size={14} aria-hidden="true" />{t('toolbox.snippets.add')}
        </button>
      </div>

      {status === 'error' && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="alert" className="text-sm text-down">{t('toolbox.snippets.loadError')}</p>
          <button className={settingButtonClass} type="button" onClick={() => void load()}>{t('toolbox.snippets.retry')}</button>
        </div>
      )}
      {(status === 'loading' || status === 'idle') && (
        <p role="status" className="text-sm text-ink-2">{t('toolbox.snippets.loading')}</p>
      )}

      {status === 'ready' && (
        <>
          {draft && (
            <form onSubmit={save} className="management-list mb-4 grid gap-3 p-4">
              <h3 className="text-sm font-semibold text-ink">{t(snippets.some(snippet => snippet.id === draft.id) ? 'toolbox.snippets.editTitle' : 'toolbox.snippets.add')}</h3>
              <div>
                <label htmlFor={nameId} className="mb-1 block text-xs font-medium text-ink-2">{t('toolbox.snippets.name')}</label>
                <input id={nameId} value={draft.name} autoFocus required maxLength={120} disabled={saving}
                  className={settingFieldClass} onChange={event => setDraft({ ...draft, name: event.target.value })} />
              </div>
              <div>
                <label htmlFor={codeId} className="mb-1 block text-xs font-medium text-ink-2">{t('toolbox.snippets.code')}</label>
                <textarea id={codeId} value={draft.code} required rows={6} spellCheck={false} disabled={saving}
                  className={`${settingFieldClass} resize-y font-mono`} onChange={event => setDraft({ ...draft, code: event.target.value })} />
              </div>
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" className={settingButtonClass} disabled={saving} onClick={closeEditor}>{t('common.cancel')}</button>
                <button type="submit" className={primaryButtonClass} disabled={saving || !draft.name.trim() || !draft.code.trim()}>{t('common.save')}</button>
              </div>
            </form>
          )}

          <label className="relative mb-3 block">
            <Search size={16} className="pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input type="search" value={query} disabled={!!deleteId} onChange={event => setQuery(event.target.value)}
              className={`${settingFieldClass} ps-9`} aria-label={t('toolbox.snippets.search')} placeholder={t('toolbox.snippets.search')} />
          </label>

          {results.length ? (
            <ul className="management-list">
              {results.map(snippet => (
                <li key={snippet.id} className="management-list-row px-4 py-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="min-w-0 break-words text-sm font-semibold text-ink">{snippet.name}</h3>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label={snippet.name}>
                      <button type="button" className={settingButtonClass} onClick={() => void copy(snippet.code)}>
                        <Copy size={13} aria-hidden="true" />{t('toolbox.snippets.copy')}
                      </button>
                      <button type="button" className={settingButtonClass} disabled={saving || !!draft || !!deleteId}
                        onClick={event => {
                          invoker.current = event.currentTarget;
                          setDraft(snippet);
                        }}>{t('toolbox.snippets.edit')}</button>
                      <button type="button" className={settingButtonClass} disabled={saving || !!draft || !!deleteId}
                        onClick={event => {
                          invoker.current = event.currentTarget;
                          setDeleteId(snippet.id);
                        }}>{t('toolbox.snippets.delete')}</button>
                    </div>
                  </div>
                  <pre tabIndex={0} aria-label={t('toolbox.snippets.code')}
                    className="m-0 max-h-48 overflow-auto rounded-md bg-surf-2 px-3 py-2 font-mono text-xs leading-relaxed text-ink-2 focus-visible:outline-primary"><code>{snippet.code}</code></pre>
                  {deleteId === snippet.id && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                      <p className="me-auto" role="status">{t('toolbox.snippets.confirmDelete')}</p>
                      <button type="button" autoFocus className={settingButtonClass} disabled={saving} onClick={closeDeletion}>{t('common.cancel')}</button>
                      <button type="button" className={settingDangerButtonClass} disabled={saving} onClick={() => void remove(snippet.id)}>{t('toolbox.snippets.confirmDeleteAction')}</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : !draft && (
            <p className="rounded-md border border-dashed border-line p-6 text-center text-sm text-ink-2" role="status">
              {t(filter ? 'toolbox.snippets.noResults' : 'toolbox.snippets.empty')}
            </p>
          )}
        </>
      )}
    </section>
  );
}
