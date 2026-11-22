import type { ComponentType } from 'react';
import { Braces, type LucideIcon } from 'lucide-react';
import { SnippetLibrary } from './SnippetLibrary';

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
