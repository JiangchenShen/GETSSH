import React, { useEffect, useRef, useState } from 'react';
import { Download, PackagePlus, Settings2, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { usePluginStore } from '../store/pluginStore';
import { settingButtonClass, settingFieldClass, SettingsToggle } from './settings/SettingsControls';

type PendingInstall = { manifest: any; tempDir: string; sourceDir: string };
const buttonClass = settingButtonClass;
const primaryButton = 'inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md bg-primary px-3.5 text-sm font-medium text-[var(--primary-ink)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-50';

export const PluginSettings: React.FC = () => {
  const { t, i18n } = useTranslation();
  const zh = i18n.language.startsWith('zh');
  const { installedPlugins, setPlugins } = usePluginStore();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingInstall, setPendingInstall] = useState<PendingInstall | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => { void window.electronAPI.getPluginsList().then(list => setPlugins(list || [])).catch(reason => setError(String(reason))); }, [setPlugins]);

  const previewFile = async (file?: File) => {
    if (!file || loading) return;
    const realPath = window.electronAPI.getPathForFile?.(file) || (file as File & { path?: string }).path;
    if (!realPath || !realPath.toLowerCase().endsWith('.zip')) { setError(zh ? '请选择本地 ZIP 插件包' : 'Choose a local ZIP plugin package'); return; }
    setLoading(true); setError('');
    try {
      if (pendingInstall) await window.electronAPI.abortPluginInstall(pendingInstall.tempDir);
      setPendingInstall(null);
      const result = await window.electronAPI.previewPlugin(realPath);
      if (!result.success || !result.manifest || !result.tempDir || !result.sourceDir) throw new Error(result.error || 'Plugin preview failed');
      setPendingInstall({ manifest: result.manifest, tempDir: result.tempDir, sourceDir: result.sourceDir });
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setLoading(false); if (fileInput.current) fileInput.current.value = ''; }
  };

  const cancelInstall = async () => {
    if (!pendingInstall || loading) return;
    setLoading(true); setError('');
    try {
      const result = await window.electronAPI.abortPluginInstall(pendingInstall.tempDir);
      if (!result.success) throw new Error(result.error || (zh ? '已取消安装，但临时文件未能清理。请重新选择插件包。' : 'Installation cancelled, but temporary files could not be removed. Choose the plugin package again.'));
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setPendingInstall(null); setLoading(false); }
  };

  const confirmInstall = async () => {
    if (!pendingInstall || loading) return;
    setLoading(true); setError('');
    try {
      const result = await window.electronAPI.commitPluginInstall(pendingInstall);
      if (!result.success) throw new Error(result.error || 'Plugin install failed');
      setPlugins(await window.electronAPI.getPluginsList() || []);
      setPendingInstall(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setLoading(false); }
  };

  const uninstall = async (name: string, displayName: string) => {
    if (!window.confirm(t('plugins.uninstallConfirm', { name: displayName }))) return;
    setLoading(true); setError('');
    try {
      const result = await window.electronAPI.uninstallPlugin(name);
      if (!result.success) throw new Error(result.error || 'Uninstall failed');
      setPlugins(await window.electronAPI.getPluginsList() || []);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setLoading(false); }
  };

  const capabilities: string[] = pendingInstall?.manifest?.getssh?.capabilities || [];
  const riskText: Record<string, string> = {
    'storage:unlimited': zh ? '无限制本地存储' : 'Unlimited local storage',
    'storage:extended': zh ? '扩展本地存储' : 'Extended local storage',
    'ssh:write': zh ? '可以向 SSH 会话写入命令' : 'Can write commands to SSH sessions',
    'ssh:read': zh ? '可以读取 SSH 会话输出' : 'Can read SSH session output',
    'host:clipboard': zh ? '可以读写系统剪贴板' : 'Can read and write the system clipboard',
    lifecycle: zh ? '标准生命周期管理' : 'Standard lifecycle management',
  };

  return <div className="space-y-6">
    <div onDrop={event => { event.preventDefault(); void previewFile(event.dataTransfer.files[0]); }}
      onDragOver={event => event.preventDefault()}
      className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-line bg-surf px-4 py-3.5">
      <p className="flex min-w-0 items-center gap-2.5 text-xs text-ink-2">
        <Download size={16} className="shrink-0 text-primary" aria-hidden="true" />
        {zh ? '将 ZIP 插件包拖到这里' : 'Drop a ZIP plugin package here'}
      </p>
      <button type="button" onClick={() => fileInput.current?.click()} disabled={loading} className={primaryButton}>
        <PackagePlus size={15} aria-hidden="true" />{zh ? '安装本地 ZIP' : 'Install local ZIP'}
      </button>
      <input ref={fileInput} type="file" accept=".zip,application/zip" onChange={event => void previewFile(event.target.files?.[0])} className="sr-only" tabIndex={-1}
        aria-label={zh ? '选择本地插件包' : 'Choose local plugin package'} />
    </div>

    {error && !pendingInstall && <p role="alert" className="border-l-2 border-down bg-down/10 px-3 py-2 text-sm text-down">{error}</p>}

    <section>
      <h2 className="mb-3 flex items-baseline gap-2 text-sm font-semibold">{t('plugins.installed')}<span className="font-mono text-xs font-normal text-ink-3">{installedPlugins.length}</span></h2>
      <div className="management-cards">
        {installedPlugins.length === 0 && <p className="management-empty">{t('plugins.noPlugins')}</p>}
        {installedPlugins.map(plugin => {
          const name = (plugin as any).getssh?.name || plugin.displayName || plugin.name;
          return <article key={plugin.name} className="management-card px-4 py-3.5">
            <div className="flex items-start gap-3">
              <span className="grid size-8 shrink-0 place-items-center rounded-md bg-surf-2 text-sm font-medium text-ink-2" aria-hidden="true">{name.charAt(0).toUpperCase()}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-1.5">
                  <h3 className="max-w-full break-words text-sm font-semibold text-ink">{name}</h3>
                  <span className="font-mono text-xs text-ink-3">v{plugin.version}</span>
                </div>
                {plugin.description && <p className="mt-1 break-words text-xs leading-relaxed text-ink-2">{plugin.description}</p>}
              </div>
              <button type="button" onClick={() => void uninstall(plugin.name, name)} disabled={loading} title={t('plugins.uninstall')} aria-label={`${t('plugins.uninstall')}: ${name}`}
                className="grid size-8 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-down/10 hover:text-down focus-visible:outline-2 focus-visible:outline-down disabled:opacity-40">
                <Trash2 size={14} aria-hidden="true" />
              </button>
            </div>
            <PluginConfigPanel pluginId={plugin.name} />
          </article>;
        })}
      </div>
    </section>

    {pendingInstall && <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-scrim p-4" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) void cancelInstall(); }}><div role="dialog" aria-modal="true" aria-label={t('plugins.permissionReview', 'Permission review')} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-line bg-surf p-6 text-ink shadow-2xl"><div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{t('plugins.permissionReview', 'Permission review')}</h2><p className="mt-1 text-sm text-ink-2">{pendingInstall.manifest.getssh?.name || pendingInstall.manifest.displayName || pendingInstall.manifest.name} · v{pendingInstall.manifest.version}</p></div><button type="button" onClick={() => void cancelInstall()} disabled={loading} aria-label={zh ? '取消安装' : 'Cancel installation'} className="rounded-md p-1.5 text-ink-3 hover:bg-surf-2 disabled:opacity-50"><X size={17} /></button></div><p className="mt-4 text-xs leading-relaxed text-ink-2">{zh ? '请检查该插件请求的能力。安装后是否实际运行，还取决于设置中的插件权限模式。' : 'Review requested capabilities. Whether backend code runs also depends on the plugin permission mode in Settings.'}</p><div className="mt-4 border-y border-line">{capabilities.length ? capabilities.map(capability => <div key={capability} className="border-b border-line-soft py-2.5 last:border-b-0"><code className="font-mono text-xs text-ink">{capability}</code><p className="mt-1 text-xs text-ink-3">{riskText[capability] || (zh ? '未识别的能力，请确认来源。' : 'Unrecognized capability; verify the source.')}</p></div>) : <p className="py-3 text-xs text-ink-3">{t('plugins.caps.none', 'No special capabilities requested.')}</p>}</div>{error && <p role="alert" className="mt-4 border-l-2 border-down bg-down/10 px-3 py-2 text-sm text-down">{error}</p>}<div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => void cancelInstall()} disabled={loading} className={buttonClass}>{t('common.cancel')}</button><button type="button" onClick={() => void confirmInstall()} disabled={loading} className="min-h-9 rounded-md bg-primary px-3 text-sm font-medium text-[var(--primary-ink)] hover:opacity-90 disabled:opacity-50">{loading ? t('common.loading') : t('plugins.confirmInstall', 'Accept & install')}</button></div></div></div>}
  </div>;
};

const PluginConfigPanel: React.FC<{ pluginId: string }> = ({ pluginId }) => {
  const { t, i18n } = useTranslation();
  const schema = usePluginStore(state => state.settingsSchemas[pluginId]);
  const [open, setOpen] = useState(false);
  const [formData, setFormData] = useState<Record<string, any>>({});
  // Password settings: the form never gets their values, only which ones are saved.
  const [savedPasswords, setSavedPasswords] = useState<string[]>([]);
  const [clearedPasswords, setClearedPasswords] = useState<string[]>([]);
  const draftsBeforeClear = useRef<Record<string, string>>({});
  const [configLoading, setConfigLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open || !schema?.length) {
      draftsBeforeClear.current = {};
      setFormData({}); setClearedPasswords([]);
      return;
    }
    let active = true;
    setConfigLoading(true); setError(''); setClearedPasswords([]); draftsBeforeClear.current = {};
    const plain = schema.filter(field => field.type !== 'password');
    void Promise.all([
      Promise.all(plain.map(async field => [field.id, await window.electronAPI.pluginStorageGet(pluginId, field.id)] as const)),
      window.electronAPI.pluginSavedPasswords(pluginId),
    ])
      .then(([entries, saved]) => {
        if (!active) return;
        setFormData(Object.fromEntries([
          ...entries.map(([id, value]) => [id, value ?? schema.find(field => field.id === id)?.default]),
          ...schema.filter(field => field.type === 'password').map(field => [field.id, '']),
        ]));
        setSavedPasswords(saved);
      })
      .catch(reason => { if (active) setError(String(reason)); })
      .finally(() => { if (active) setConfigLoading(false); });
    return () => { active = false; draftsBeforeClear.current = {}; };
  }, [open, pluginId, schema]);
  if (!schema?.length) return null;
  const zh = i18n.language.startsWith('zh');
  const isPassword = (key: string) => schema.some(field => field.id === key && field.type === 'password');
  const clearPassword = (key: string) => {
    if (saving || configLoading || clearedPasswords.includes(key)) return;
    draftsBeforeClear.current[key] = formData[key] || '';
    setClearedPasswords([...clearedPasswords, key]);
    setFormData({ ...formData, [key]: '' });
  };
  const undoClear = (key: string) => {
    if (saving || configLoading) return;
    setClearedPasswords(clearedPasswords.filter(id => id !== key));
    setFormData({ ...formData, [key]: draftsBeforeClear.current[key] || '' });
    delete draftsBeforeClear.current[key];
  };
  const save = async () => {
    if (saving || configLoading) return;
    setSaving(true); setError('');
    try {
      // An empty password field keeps what is saved; "Clear" removes it.
      const changes = Object.entries(formData).filter(([key, value]) => !isPassword(key) || value !== '' || clearedPasswords.includes(key));
      const settled = await Promise.allSettled(changes.map(([key, value]) => window.electronAPI.pluginStorageSet(pluginId, key, value)));
      const saved = settled.map(result => result.status === 'fulfilled' ? result.value : {
        success: false, error: result.reason instanceof Error ? result.reason.message : String(result.reason),
      });
      // An acknowledged write is no longer a pending deletion, even if another field or reload fails.
      const storedPasswords = changes.filter(([key], index) => isPassword(key) && saved[index]?.success);
      if (storedPasswords.length) {
        const updatedSaved = new Set(savedPasswords);
        for (const [key, value] of storedPasswords) {
          if (value === '') updatedSaved.delete(key); else updatedSaved.add(key);
          delete draftsBeforeClear.current[key];
        }
        setSavedPasswords([...updatedSaved]);
        setClearedPasswords(pending => pending.filter(key => !storedPasswords.some(([stored]) => stored === key)));
        setFormData(current => ({ ...current, ...Object.fromEntries(storedPasswords.map(([key]) => [key, ''])) }));
      }
      for (const result of saved) {
        if (!result?.success) throw new Error(result?.error || (i18n.language.startsWith('zh') ? '插件配置未保存，请重试。' : 'Plugin settings were not saved. Please try again.'));
      }
      const reloaded = await window.electronAPI.reloadPlugin(pluginId);
      if (!reloaded?.success) throw new Error(reloaded?.error || (i18n.language.startsWith('zh') ? '配置已保存，但插件未能重新加载，请重试。' : 'Settings were saved, but the plugin could not reload. Please try again.'));
      setOpen(false);
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setSaving(false); }
  };
  return <div className="mt-3 border-t border-line-soft pt-3">
    <button type="button" onClick={() => setOpen(!open)} disabled={saving} aria-expanded={open} className={buttonClass}><Settings2 size={13} aria-hidden="true" />{zh ? '配置插件' : 'Configure plugin'}</button>
    {open && <div className="ui-section-enter mt-3 max-w-xl space-y-3">
      {schema.map(field => <div key={field.id} className="text-xs text-ink-2">
        {field.type === 'boolean' ? (
          <div className="flex items-start justify-between gap-4 py-1">
            <div className="min-w-0">
              <div className="font-medium">{field.label}</div>
              {field.description && <span className="mt-0.5 block text-ink-3">{field.description}</span>}
            </div>
            <SettingsToggle
              checked={!!formData[field.id]}
              onChange={checked => setFormData({ ...formData, [field.id]: checked })}
              label={field.label}
              disabled={saving || configLoading}
            />
          </div>
        ) : (
          <label className="block">
            <span className="font-medium">{field.label}</span>
            {field.description && <span className="mt-0.5 block text-ink-3">{field.description}</span>}
            <input type={field.type === 'password' ? 'password' : field.type === 'number' ? 'number' : 'text'} disabled={saving || configLoading} value={formData[field.id] ?? ''} placeholder={field.type === 'password' && savedPasswords.includes(field.id) && !clearedPasswords.includes(field.id) ? (zh ? '已保存，留空不修改' : 'Saved. Leave empty to keep it') : undefined} onChange={event => setFormData({ ...formData, [field.id]: field.type === 'number' ? Number(event.target.value) : event.target.value })} className={`mt-1.5 block ${settingFieldClass}`} />
          </label>
        )}
        {field.type === 'password' && savedPasswords.includes(field.id) && <div className="mt-1.5 flex flex-wrap items-center gap-2">
          {clearedPasswords.includes(field.id) ? <>
            <span role="status" className="text-ink-3">{formData[field.id] ? (zh ? '保存后替换已保存的值' : 'Will replace on save') : (zh ? '保存后清除' : 'Will clear on save')}</span>
            <button type="button" disabled={saving || configLoading} onClick={() => undoClear(field.id)} className={buttonClass}>{zh ? '撤销' : 'Undo'}</button>
          </> : <button type="button" disabled={saving || configLoading} onClick={() => clearPassword(field.id)} className={buttonClass}>{zh ? '清除已保存的值' : 'Clear saved value'}</button>}
        </div>}
      </div>)}
      {error && <p role="alert" className="text-xs text-down">{error}</p>}
      <button type="button" onClick={() => void save()} disabled={saving || configLoading} className={buttonClass}>{saving || configLoading ? t('common.loading') : (zh ? '保存并重新加载插件' : 'Save & reload plugin')}</button>
    </div>}
  </div>;
};
