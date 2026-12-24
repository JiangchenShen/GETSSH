import { EventEmitter, once } from 'node:events';
import type { AddressInfo } from 'node:net';
import { Server, utils, type Client } from 'ssh2';
import { expect, it, vi } from 'vitest';
import type { ToolboxDiagnosticStep, ToolboxTarget } from '../../../src/types/toolbox';

const mocks = vi.hoisted(() => ({
  captureToolbox: vi.fn(),
  savedConnection: vi.fn(),
}));
vi.mock('electron', () => ({
  BrowserWindow: { getAllWindows: () => [] },
  dialog: {},
  powerSaveBlocker: { start: () => 1, stop: () => {} },
}));
vi.mock('../handlers/toolboxHandler', () => ({ registerToolboxHandlers: mocks.captureToolbox }));
vi.mock('./savedConnection', () => ({ savedConnection: mocks.savedConnection }));
vi.mock('./getsshStore', () => ({ toStoreError: (error: unknown) => error }));
vi.mock('../handlers/ptyHandler', () => ({
  sessionProtocols: new Map(),
  spawnLocalTerminal: vi.fn(),
  spawnTelnetSession: vi.fn(),
  ptyWrite: vi.fn(),
  ptyResize: vi.fn(),
  ptyKill: vi.fn(),
}));
vi.mock('./SSHBridge', () => ({ sshBridge: { cleanupSession: vi.fn() } }));
vi.mock('../tidal/tidalBridge', () => ({ tidalBridge: { setSessionTerminator: vi.fn() } }));
vi.mock('../windowRegistry', () => ({ broadcastToAllWindows: vi.fn(), isKnownTopLevelSender: () => true }));

import { registerSshHandlers } from '../handlers/sshHandler';
import { connectionManager } from './ConnectionManager';
import { runToolboxExec } from './toolboxExec';

it('reuses the host trust flow for a saved SSH profile and executes without opening a terminal pane', async () => {
  const seen = { shell: 0, exec: 0, subsystem: 0 };
  const server = new Server({ hostKeys: [utils.generateKeyPairSync('ed25519').private] }, client => {
    client.on('error', () => {});
    client.on('authentication', context => {
      if (context.method === 'password' && context.username === 'local-test' && context.password === 'local-test') {
        context.accept();
      } else {
        context.reject(['password']);
      }
    });
    client.on('ready', () => client.on('session', accept => {
      const session = accept();
      session.on('shell', (_acceptShell, reject) => { seen.shell++; reject(); });
      session.on('subsystem', (_acceptSubsystem, reject) => { seen.subsystem++; reject(); });
      session.on('exec', (acceptExec, reject, info) => {
        if (info.command !== 'fixture-read') {
          reject();
          return;
        }
        seen.exec++;
        const stream = acceptExec();
        stream.on('error', () => {});
        stream.write('test output\n');
        stream.exit(0);
        stream.end();
      });
    }));
  });
  const eventHandlers = new Map<string, (...args: any[]) => unknown>();
  registerSshHandlers({
    handle: vi.fn(),
    on: (key: string, handler: (...args: any[]) => unknown) => eventHandlers.set(key, handler),
  } as unknown as Electron.IpcMain, { getPath: () => '/nonexistent' } as unknown as Electron.App, () => null);
  const sender = Object.assign(new EventEmitter(), {
    id: 1,
    isDestroyed: () => false,
    send(channel: string, value: { requestId: string }) {
      if (channel !== 'prompt-host-verification') return;
      const approve = eventHandlers.get('host-verification-result')!;
      void approve({ sender }, { requestId: value.requestId, result: 'accept-once' });
    },
  });
  const transport = mocks.captureToolbox.mock.calls[0][1] as {
    connect(
      target: ToolboxTarget, workspaceId: string, window: unknown, signal: AbortSignal,
      trace: (step: ToolboxDiagnosticStep) => void,
    ): Promise<{ client: Client; close(): void }>;
  };
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  const target = { id: 'fixture-id', name: 'Loopback', host: '127.0.0.1', port: (server.address() as AddressInfo).port, username: 'local-test' };
  const wipe = vi.fn();
  mocks.savedConnection.mockReturnValue({ host: target.host, port: target.port, username: target.username, password: 'local-test', wipe });
  const abort = new AbortController();
  const steps: ToolboxDiagnosticStep[] = [];
  try {
    const connection = await transport.connect(target, 'default', sender, abort.signal, step => steps.push(step));
    expect(connectionManager.sessions.size).toBe(0);
    expect(wipe).toHaveBeenCalledOnce();
    expect(steps).toContainEqual({ stage: 'hostKey', state: 'ok' });
    expect(steps).toContainEqual({ stage: 'authentication', state: 'ok' });
    const result = await runToolboxExec(connection.client, 'fixture-read', abort.signal);
    expect(result).toEqual({ stdout: 'test output\n', stderr: '', exitCode: 0, truncated: false });
    expect(seen).toEqual({ shell: 0, exec: 1, subsystem: 0 });
    connection.close();
  } finally {
    abort.abort();
    server.close();
  }
});
