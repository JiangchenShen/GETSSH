import { app } from 'electron';
import { spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getRustCorePath } from './utils/rustCorePath';
import { getAppEdition, type AppEdition } from './edition';

const TOKEN_PATTERN = /^[a-f0-9]{32}$/;

// The runner owns the root; create a fresh child before backend imports can resolve user paths.
let smokeHome: string | undefined;
if (shouldRunPackagedStartupSmoke(app.isPackaged)) {
  // Nobody answers Electron's dialog for an uncaught exception in CI, and it hung a job: report
  // the error as the smoke result and leave instead.
  process.on('uncaughtException', error => {
    try {
      writePackagedStartupSmokeResult({
        status: 'error',
        platform: process.platform,
        arch: process.arch,
        electron: process.versions.electron || 'unknown',
        error: error instanceof Error ? error.stack || error.message : String(error),
      });
    } catch {
      // A result is already there.
    }
    app.exit(1);
  });
  const root = path.join(os.tmpdir(), `getssh-startup-smoke-${getSmokeToken()}`);
  if (process.env.HOME !== root || process.env.USERPROFILE !== root) {
    throw new Error('Packaged-startup smoke requires the isolated runner');
  }
  const rootStat = fs.lstatSync(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) {
    throw new Error('Invalid packaged-startup temporary root');
  }
  smokeHome = path.join(root, 'home');
  fs.mkdirSync(smokeHome, { mode: 0o700 });
  const userData = path.join(smokeHome, 'user-data');
  fs.mkdirSync(userData, { mode: 0o700 });
  process.env.HOME = smokeHome;
  process.env.USERPROFILE = smokeHome;
  app.setPath('home', smokeHome);
  app.setPath('userData', userData);
  app.setPath('sessionData', userData);
  app.commandLine.appendSwitch('use-mock-keychain');
}

const RUST_MODULE_EXPORTS: Record<string, readonly string[]> = {
  'getssh-kv': ['initDb', 'getVal', 'setVal'],
  'getssh-sysprobe': ['getSystemStats'],
  'getssh-unarchive': ['extractPlugin'],
  'getssh-vault': ['encryptVault', 'decryptVault'],
  'sftp-stream': ['SftpDownloader', 'SftpUploader'],
  'tidal-engine': ['initTidalEngine', 'bootstrapWorkspace'],
  'audit-stream': ['AuditStream'],
  'ocean-sentinel': ['sanitize', 'rehydrate'],
  'getssh-store': ['configure', 'start', 'appState', 'engineVersion', 'listProfiles', 'saveProfiles', 'connectSecrets', 'setAppSecret', 'getAppSecret'],
};

export interface PackagedStartupSmokeResult {
  status: 'ok' | 'error';
  platform: NodeJS.Platform;
  arch: string;
  electron: string;
  edition?: AppEdition;
  modules?: string[];
  error?: string;
}

function getSmokeToken(): string | null {
  if (process.env.CI !== 'true') return null;
  const token = process.env.GETSSH_CI_STARTUP_SMOKE_TOKEN;
  return token && TOKEN_PATTERN.test(token) ? token : null;
}

function getResultPath(): string {
  const token = getSmokeToken();
  if (!token) throw new Error('Invalid packaged-startup smoke token');
  return path.join(os.tmpdir(), `getssh-startup-smoke-${token}.json`);
}

function assertExports(moduleName: string, loaded: unknown, expected: readonly string[]): void {
  if (!loaded || (typeof loaded !== 'object' && typeof loaded !== 'function')) {
    throw new Error(`${moduleName} did not return a module object`);
  }
  for (const exportName of expected) {
    if (typeof (loaded as Record<string, unknown>)[exportName] !== 'function') {
      throw new Error(`${moduleName} is missing native export ${exportName}`);
    }
  }
}

/**
 * Opens a fresh data directory with the packaged getssh-store (this OS's real device key, a temporary
 * directory, nothing that can prompt) and round-trips a sealed credential and an app secret. The
 * directory stays behind: the store keeps its databases open until the process exits, and Windows
 * cannot delete open files.
 */
/**
 * GitHub's macOS runners only. A Mac without a Secure Enclave (the Intel runner) keeps the store's
 * device key in the default keychain, which macOS looks up under HOME, and the smoke's HOME is a
 * fresh directory: adding the item waited for a "keychain not found" prompt nobody answers. An
 * unlocked keychain there, made the default, lets that path run. Never on a person's Mac: it
 * would change their keychain settings.
 */
function prepareCiKeychain(): void {
  if (process.platform !== 'darwin' || process.env.GITHUB_ACTIONS !== 'true') return;
  const keychain = path.join(os.homedir(), 'Library', 'Keychains', 'login.keychain-db');
  fs.mkdirSync(path.dirname(keychain), { recursive: true, mode: 0o700 });
  for (const args of [
    ['create-keychain', '-p', 'getssh-smoke', keychain],
    ['set-keychain-settings', keychain],
    ['unlock-keychain', '-p', 'getssh-smoke', keychain],
    ['list-keychains', '-d', 'user', '-s', keychain],
    ['default-keychain', '-d', 'user', '-s', keychain],
  ]) {
    const result = spawnSync('security', args, { encoding: 'utf8', timeout: 15_000 });
    if (result.status !== 0) throw new Error(`security ${args[0]} failed: ${(result.stderr || result.error?.message || '').trim()}`);
  }
}

async function testStore(store: any): Promise<string> {
  prepareCiKeychain();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'getssh-startup-store-'));
  store.configure(dir, 'startup-smoke');
  await store.start();
  const state = store.appState();
  if (state.phase !== 'ready') throw new Error('getssh-store did not open a fresh data directory');
  const marker = 'GETSSH_STORE_SMOKE_OK';
  store.saveProfiles('default', [{ id: 'startup-smoke', host: '127.0.0.1', username: 'smoke', password: marker }]);
  const [profile] = store.listProfiles('default');
  if (!profile?.hasPassword || JSON.stringify(profile).includes(marker)) throw new Error('getssh-store listed a profile wrongly');
  const secrets = store.connectSecrets('default', 'startup-smoke');
  try {
    if (secrets.password?.toString('utf8') !== marker) throw new Error('getssh-store credentials did not round-trip');
  } finally {
    secrets.password?.fill(0);
  }
  store.setAppSecret('startup-smoke', marker);
  const secret: Buffer | null = store.getAppSecret('startup-smoke');
  try {
    if (secret?.toString('utf8') !== marker) throw new Error('getssh-store app secrets did not round-trip');
  } finally {
    secret?.fill(0);
  }
  return state.deviceBackend;
}

function assertNativeTool(fileName: string): void {
  const toolPath = path.join(process.resourcesPath, fileName);
  const accessMode = process.platform === 'win32' ? fs.constants.F_OK : fs.constants.X_OK;
  fs.accessSync(toolPath, accessMode);
  if (fs.statSync(toolPath).size === 0) {
    throw new Error(`${fileName} is empty`);
  }
}

function testLocalPty(nodePty: any): Promise<void> {
  return new Promise((resolve, reject) => {
    const marker = 'GETSSH_PTY_SMOKE_OK';
    const windowsPowerShell = process.env.SystemRoot
      ? path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe')
      : 'powershell.exe';
    const command = process.platform === 'win32' ? windowsPowerShell : '/bin/sh';
    const args = process.platform === 'win32'
      ? ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', `Write-Output ${marker}`]
      : ['-c', `printf ${marker}`];
    const env = Object.fromEntries(
      Object.entries(process.env).filter((entry): entry is [string, string] => entry[1] !== undefined)
    );

    let output = '';
    let settled = false;
    let terminal: any;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      if (error) reject(error);
      else resolve();
    };
    const timeout = setTimeout(() => {
      try { terminal?.kill(); } catch {}
      finish(new Error(`node-pty command timed out on ${process.platform}/${process.arch}`));
    }, 10_000);

    try {
      terminal = nodePty.spawn(command, args, {
        name: 'xterm-256color',
        cols: 80,
        rows: 24,
        cwd: os.tmpdir(),
        env,
      });
      terminal.onData((data: string) => {
        if (output.length < 4096) output += data;
      });
      terminal.onExit(({ exitCode }: { exitCode: number }) => {
        if (exitCode !== 0) {
          finish(new Error(`node-pty command exited with ${exitCode}`));
        } else if (!output.includes(marker)) {
          finish(new Error(`node-pty command did not emit its marker: ${JSON.stringify(output)}`));
        } else {
          finish();
        }
      });
    } catch (error) {
      finish(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

function testLocalSshTransport(ssh2: any): Promise<void> {
  return new Promise((resolve, reject) => {
    let client: any;
    let server: any;
    let serverConnection: any;
    let settled = false;
    let timeout: NodeJS.Timeout | undefined;

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      try { client?.end(); } catch {}
      try { serverConnection?.end(); } catch {}
      try { server?.close(); } catch {}
      if (error) reject(error);
      else resolve();
    };

    timeout = setTimeout(() => {
      finish(new Error(`ssh2 loopback handshake timed out on ${process.platform}/${process.arch}`));
    }, 10_000);

    try {
      const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
      const hostKey = privateKey.export({ type: 'pkcs1', format: 'pem' });
      server = new ssh2.Server({ hostKeys: [hostKey] }, (connection: any) => {
        serverConnection = connection;
        connection.on('authentication', (context: any) => {
          if (context.method === 'none' && context.username === 'getssh-startup-smoke') {
            context.accept();
          } else {
            context.reject();
          }
        });
        connection.on('error', (error: Error) => finish(error));
      });
      server.on('error', (error: Error) => finish(error));
      server.listen(0, '127.0.0.1', () => {
        const address = server.address();
        if (!address || typeof address === 'string') {
          finish(new Error('ssh2 loopback server did not expose a TCP port'));
          return;
        }

        client = new ssh2.Client();
        client.on('ready', () => finish());
        client.on('error', (error: Error) => finish(error));
        client.connect({
          host: '127.0.0.1',
          port: address.port,
          username: 'getssh-startup-smoke',
          readyTimeout: 8_000,
          hostVerifier: () => true,
        });
      });
    } catch (error) {
      finish(error instanceof Error ? error : new Error(String(error)));
    }
  });
}

/**
 * One named step with its own deadline, logged as it starts: a step that never settles fails the
 * smoke with its name instead of leaving the runner waiting on a silent app.
 */
function step<T>(name: string, run: () => Promise<T> | T, ms = 30_000): Promise<T> {
  console.log(`[startup smoke] ${name}`);
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`startup smoke step "${name}" did not finish within ${ms / 1000} s`)), ms);
    Promise.resolve().then(run).then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); },
    );
  });
}

export function shouldRunPackagedStartupSmoke(isPackaged: boolean): boolean {
  return isPackaged && getSmokeToken() !== null;
}

export async function runPackagedStartupSmoke(): Promise<PackagedStartupSmokeResult> {
  if (!smokeHome || os.homedir() !== smokeHome || app.getPath('home') !== smokeHome ||
      app.getPath('userData') !== path.join(smokeHome, 'user-data') ||
      !app.commandLine.hasSwitch('use-mock-keychain')) {
    throw new Error('Packaged-startup smoke is not isolated from user data');
  }
  const loadedModules: string[] = [];

  const nodePty = await step('load node-pty', () => require('node-pty'));
  assertExports('node-pty', nodePty, ['spawn']);
  await step('run a command in a local PTY', () => testLocalPty(nodePty));
  loadedModules.push('node-pty');

  const ssh2 = await step('load ssh2', () => require('ssh2'));
  assertExports('ssh2', ssh2, ['Client', 'Server']);
  await step('SSH handshake over loopback', () => testLocalSshTransport(ssh2));
  loadedModules.push('ssh2');

  for (const [moduleName, expectedExports] of Object.entries(RUST_MODULE_EXPORTS)) {
    const loaded = await step(`load ${moduleName}`, () => require(getRustCorePath(moduleName)));
    assertExports(moduleName, loaded, expectedExports);
    if (moduleName === 'getssh-store') {
      if (!/^SQLite \d+\.\d+\.\d+/.test(loaded.engineVersion())) {
        throw new Error('getssh-store SQLite engine did not report its version');
      }
      loadedModules.push(`${moduleName} (${await step('start getssh-store with this device key', () => testStore(loaded))})`);
    } else {
      loadedModules.push(moduleName);
    }
  }

  assertNativeTool(process.platform === 'win32' ? 'watchdog.exe' : 'watchdog');
  if (process.platform === 'win32') assertNativeTool('getssh-sandbox.exe');

  return {
    status: 'ok',
    platform: process.platform,
    arch: process.arch,
    electron: process.versions.electron || 'unknown',
    edition: getAppEdition(),
    modules: loadedModules,
  };
}

export function writePackagedStartupSmokeResult(result: PackagedStartupSmokeResult): void {
  fs.writeFileSync(getResultPath(), `${JSON.stringify(result)}\n`, {
    encoding: 'utf8',
    flag: 'wx',
    mode: 0o600,
  });
}
