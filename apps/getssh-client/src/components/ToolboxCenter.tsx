import { Activity, useEffect, useId, useRef, useState, type ComponentType } from 'react';
import { ArrowLeft, Braces, ChevronRight, type LucideIcon } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ManagementHeader } from './ManagementSurface';
import { settingButtonClass } from './settings/SettingsControls';
import { SnippetLibrary } from './toolbox/SnippetLibrary';

export interface ToolboxTool {
  id: string;
  titleKey: string;
  descriptionKey: string;
  Icon: LucideIcon;
  Panel: ComponentType;
}

export const toolboxTools: readonly ToolboxTool[] = [
  {
    id: 'snippets',
    titleKey: 'toolbox.snippets.title',
    descriptionKey: 'toolbox.snippets.description',
    Icon: Braces,
    Panel: SnippetLibrary,
  },
];

export function ToolboxCenter() {
  const { t } = useTranslation();
  const descriptionId = useId();
  const [activeToolId, setActiveToolId] = useState<string | null>(null);
  const [openedToolIds, setOpenedToolIds] = useState<string[]>([]);
  const toolButton = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const activeTool = toolboxTools.find(tool => tool.id === activeToolId);

  useEffect(() => {
    if (activeToolId) titleRef.current?.focus();
    else toolButton.current?.focus();
  }, [activeToolId]);

  const openTool = (id: string, button: HTMLButtonElement) => {
    toolButton.current = button;
    setOpenedToolIds(ids => ids.includes(id) ? ids : [...ids, id]);
    setActiveToolId(id);
  };

  return (
    <main className="center-workbench management-center h-full bg-bg text-ink" aria-label={t('toolbox.title')}>
      <div className="management-main h-full overflow-y-auto">
        <div className="management-content">
          {activeTool && (
            <button type="button" className={`${settingButtonClass} mb-4`} onClick={() => setActiveToolId(null)}>
              <ArrowLeft size={14} aria-hidden="true" />{t('toolbox.back')}
            </button>
          )}
          <ManagementHeader
            title={t(activeTool?.titleKey ?? 'toolbox.title')}
            titleRef={activeTool ? titleRef : undefined}
            description={activeTool ? t(activeTool.descriptionKey) : undefined}
          />
          <div className="ui-section-enter" hidden={!!activeTool}>
            <ul className="management-cards">
              {toolboxTools.map(({ id, titleKey, descriptionKey, Icon }) => (
                <li key={id} className="min-w-0">
                  <button type="button"
                    className="management-card group grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3 p-4 text-start transition-colors hover:border-primary/40 hover:bg-surf-2 focus-visible:outline-2 focus-visible:outline-primary"
                    aria-label={t(titleKey)} aria-describedby={`${descriptionId}-${id}`}
                    onClick={event => openTool(id, event.currentTarget)}>
                    <Icon className="mt-0.5 text-primary" size={18} aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block break-words text-sm font-semibold text-ink">{t(titleKey)}</span>
                      <span id={`${descriptionId}-${id}`} className="mt-1 block break-words text-xs leading-5 text-ink-2">{t(descriptionKey)}</span>
                    </span>
                    <ChevronRight className="mt-0.5 text-ink-3 group-hover:text-primary" size={16} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          {toolboxTools.filter(tool => openedToolIds.includes(tool.id)).map(({ id, Panel }) => (
            <Activity key={id} mode={id === activeToolId ? 'visible' : 'hidden'}>
              <div className="ui-section-enter"><Panel /></div>
            </Activity>
          ))}
        </div>
      </div>
    </main>
  );
}
