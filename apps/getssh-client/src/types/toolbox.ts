export const TOOLBOX_MAX_TARGETS = 30;
export const TOOLBOX_MAX_SCRIPT_BYTES = 8192;

export interface ToolboxTarget {
  id: string;
  host: string;
  port: number;
  username: string;
  name: string;
  group?: string;
  strictHostKeyChecking?: boolean;
}

export interface ToolboxDiagnosticStep {
  stage: 'configuration' | 'proxy' | 'dns' | 'tcp' | 'handshake' | 'hostKey' | 'authentication' | 'ready';
  state: 'ok' | 'error' | 'pending';
  message?: string;
}

export type ToolboxOperation =
  | { kind: 'health' | 'snapshot' | 'diagnose' }
  | { kind: 'logs'; unit: string; minutes: 15 | 60 | 1440 }
  | { kind: 'run'; script: string };

export interface ToolboxProxy {
  type: 'http' | 'socks5';
  host: string;
  port: number;
}

export interface ToolboxRequest {
  workspaceId: string;
  profileIds: string[];
  operation: ToolboxOperation;
  proxy?: ToolboxProxy;
  language?: 'zh-CN' | 'en-US';
}

export interface ToolboxOutputFields {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  truncated: boolean;
  error?: string;
}

export interface ToolboxOutput extends ToolboxOutputFields {
  id: string;
}

export interface ToolboxReport {
  target: ToolboxTarget;
  at: number;
  outputs: ToolboxOutput[];
  diagnostics?: ToolboxDiagnosticStep[];
  error?: string;
}

export interface ToolboxResponse {
  status: 'completed' | 'cancelled' | 'error';
  reports: ToolboxReport[];
  error?: string;
}

export interface ToolboxApi {
  request: (request: ToolboxRequest) => Promise<ToolboxResponse>;
  redact: (workspaceId: string, text: string) => Promise<{ ok: boolean; text?: string }>;
  cancel: (workspaceId: string) => Promise<boolean>;
}
