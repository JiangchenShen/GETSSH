import type { AppConfig } from '../store/appStore';
import type { SessionProfile, SSHConnectConfig } from '../store/sessionStore';

export interface WorkspaceEnvHooks {
  defaultPath?: string;
  onConnect?: string;
}

const quoteShellArg = (value: string) => `'${value.replace(/'/g, `'"'"'`)}'`;

const buildCdCommand = (rawDir?: string): string => {
  const dir = rawDir?.trim();
  if (!dir) return '';
  if (dir === '~') return 'cd -- "$HOME"';
  if (dir.startsWith('~/')) {
    const rest = dir.slice(2);
    return rest ? `cd -- "$HOME/"${quoteShellArg(rest)}` : 'cd -- "$HOME"';
  }
  return `cd -- ${quoteShellArg(dir)}`;
};

export const buildStartupCommand = (session: Partial<SessionProfile>, workspaceHooks?: WorkspaceEnvHooks) => {
  const sessionDir = session.initialDirectory?.trim();
  const wsDir = workspaceHooks?.defaultPath?.trim();
  // Workspace defaultPath initializes to "~" in EnvironmentHooksTab; omit redundant cd when no custom path is set.
  const effectiveDir = sessionDir || (wsDir && wsDir !== '~' ? wsDir : '');
  return [
    buildCdCommand(effectiveDir),
    workspaceHooks?.onConnect?.trim() || '',
    session.postConnectScript?.trim() || '',
  ].filter(Boolean).join('\n');
};

export const buildConnectionConfig = (session: Partial<SessionProfile>, appConfig: AppConfig): SSHConnectConfig => {
  const protocol = session.protocol === 'auto' ? 'ssh' : (session.protocol || 'ssh');
  return {
    host: session.host || '',
    username: session.username || '',
    password: session.password,
    privateKeyPath: session.privateKeyPath ?? undefined,
    passphrase: session.passphrase ?? undefined,
    port: session.port || (protocol === 'telnet' ? 23 : appConfig.defaultPort || 22),
    keepaliveInterval: session.useKeepAlive !== false ? appConfig.keepalive * 1000 : 0,
    protocol,
    proxyType: appConfig.proxyType,
    proxyHost: appConfig.proxyHost,
    proxyPort: appConfig.proxyPort,
    initScript: appConfig.initScript,
    alias: session.alias,
    strictHostKeyChecking: session.strictHostKeyChecking,
    initialDirectory: session.initialDirectory,
    postConnectScript: session.postConnectScript,
    themeOverride: session.themeOverride,
  };
};

/**
 * Pane configs go to tidal-engine, which keeps them in global state and broadcasts them to every window.
 * They must never carry credentials: use this for every tidalRegisterTab / tidalReplacePane configJson
 * and for local paneTree leaf configs. Credentials stay in the vault and in the main process.
 */
export const stripConnectionSecrets = <T extends object | null>(config: T): T => {
  if (!config || typeof config !== 'object') return config;
  if (!('password' in config) && !('passphrase' in config)) return config;
  const { password: _password, passphrase: _passphrase, ...rest } = config as T & { password?: unknown; passphrase?: unknown };
  return rest as T;
};
