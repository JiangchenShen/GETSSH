import { EventEmitter } from 'node:events';
import type { Client, ClientChannel } from 'ssh2';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { runToolboxExec } from './toolboxExec';

function fakeExec() {
  const channel = Object.assign(new EventEmitter(), {
    stderr: new EventEmitter(),
    close: vi.fn(),
    end: vi.fn(),
  });
  let opened: ((error: Error | undefined, stream: ClientChannel) => void) | undefined;
  const exec = vi.fn((_command: string, _options: unknown, open: typeof opened) => { opened = open; });
  return {
    channel,
    exec,
    client: { exec } as unknown as Client,
    open() { opened?.(undefined, channel as unknown as ClientChannel); },
  };
}

afterEach(() => vi.useRealTimers());

describe('toolbox SSH exec', () => {
  it('captures both output streams and preserves a failing exit status', async () => {
    const fixture = fakeExec();
    const task = runToolboxExec(fixture.client, 'first\nsecond', new AbortController().signal);
    expect(fixture.exec).toHaveBeenCalledExactlyOnceWith('first\nsecond', { pty: false }, expect.any(Function));
    fixture.open();
    expect(fixture.channel.end).toHaveBeenCalledOnce();
    fixture.channel.emit('data', Buffer.from('\u001b[31moutput\u001b[0m\n'));
    fixture.channel.stderr.emit('data', Buffer.from('error\n'));
    fixture.channel.emit('exit', 2);
    fixture.channel.emit('close');
    expect(await task).toEqual({ stdout: 'output\n', stderr: 'error\n', exitCode: 2, truncated: false });
  });

  it('bounds each stream and stops waiting for a close indefinitely', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const fixture = fakeExec();
    const task = runToolboxExec(fixture.client, 'command', new AbortController().signal);
    fixture.open();
    const chunk = Buffer.alloc(100_000, 97);
    fixture.channel.emit('data', chunk);
    fixture.channel.stderr.emit('data', chunk);
    await vi.advanceTimersByTimeAsync(60_000);
    const result = await task;
    expect(result.stdout).toHaveLength(64 * 1024);
    expect(result.stderr).toHaveLength(64 * 1024);
    expect(result.error).toBe('SSH command timed out');
    expect(result.truncated).toBe(true);
    expect(fixture.channel.close).toHaveBeenCalledOnce();
  });

  it('skips execution when already cancelled and closes a channel reported after cancellation', async () => {
    const fixture = fakeExec();
    const abort = new AbortController();
    const task = runToolboxExec(fixture.client, 'command', abort.signal);
    abort.abort();
    expect((await task).error).toBe('SSH command cancelled');
    fixture.open();
    expect(fixture.channel.close).toHaveBeenCalledOnce();
    await runToolboxExec(fixture.client, 'command', abort.signal);
    expect(fixture.exec).toHaveBeenCalledOnce();
  });
});
