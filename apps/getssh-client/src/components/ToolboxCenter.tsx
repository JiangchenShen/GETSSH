import { useState, type ComponentType } from 'react';
import { useTranslation } from 'react-i18next';
import { ManagementHeader } from './ManagementSurface';
import { SnippetLibrary } from './toolbox/SnippetLibrary';

export interface ToolboxTool {
  id: string;
  label: string;
  Panel: ComponentType;
}

export const toolboxTools = [
  { id: 'snippets', label: 'toolbox.snippets.title', Panel: SnippetLibrary },
] as const satisfies readonly [ToolboxTool, ...ToolboxTool[]];

export function ToolboxCenter() {
  const { t } = useTranslation();
  const [activeToolId, setActiveToolId] = useState<string>(toolboxTools[0].id);
  const tools: readonly ToolboxTool[] = toolboxTools;
  const activeTool = tools.find(tool => tool.id === activeToolId) ?? toolboxTools[0];
  const { Panel } = activeTool;

  return (
    <main className="center-workbench management-center h-full bg-bg text-ink" aria-label={t('toolbox.title')}>
      <div className="management-main h-full overflow-y-auto">
        <div className="management-content">
          <ManagementHeader title={t('toolbox.title')} />
          {tools.length > 1 && (
            <nav className="management-inline-tabs mb-5" aria-label={t('toolbox.title')}>
              {tools.map(tool => (
                <button key={tool.id} type="button" aria-pressed={tool.id === activeTool.id}
                  className="aria-pressed:border-b-primary aria-pressed:font-semibold aria-pressed:text-primary"
                  onClick={() => setActiveToolId(tool.id)}>
                  {t(tool.label)}
                </button>
              ))}
            </nav>
          )}
          <Panel key={activeTool.id} />
        </div>
      </div>
    </main>
  );
}
