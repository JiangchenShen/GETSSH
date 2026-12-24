import type { ComponentType } from 'react';
import { Activity, Braces, FileText, GitCompare, Network, TerminalSquare, type LucideIcon } from 'lucide-react';
import { SnippetLibrary } from './SnippetLibrary';
import { ToolboxBatch } from './ToolboxBatch';
import { ChangeComparison, HostCheck, ServiceLogs, SshDiagnosis } from './ToolboxInspection';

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
  {
    id: 'health',
    titleKey: 'toolbox.health.title',
    descriptionKey: 'toolbox.health.description',
    Icon: Activity,
    Panel: HostCheck,
  },
  {
    id: 'logs',
    titleKey: 'toolbox.logs.title',
    descriptionKey: 'toolbox.logs.description',
    Icon: FileText,
    Panel: ServiceLogs,
  },
  {
    id: 'diagnose',
    titleKey: 'toolbox.diagnose.title',
    descriptionKey: 'toolbox.diagnose.description',
    Icon: Network,
    Panel: SshDiagnosis,
  },
  {
    id: 'snapshot',
    titleKey: 'toolbox.snapshot.title',
    descriptionKey: 'toolbox.snapshot.description',
    Icon: GitCompare,
    Panel: ChangeComparison,
  },
  {
    id: 'batch',
    titleKey: 'toolbox.batch.title',
    descriptionKey: 'toolbox.batch.description',
    Icon: TerminalSquare,
    Panel: ToolboxBatch,
  },
];
