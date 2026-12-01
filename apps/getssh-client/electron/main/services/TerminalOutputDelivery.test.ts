import type { WebContents } from 'electron';
import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import type { TerminalOutputBatch } from '../../../src/types/ipc';

vi.mock('../utils/rustCorePath', () => ({ getRustCorePath: vi.fn() }));

import { TerminalOutputDelivery } from './TerminalOutputDelivery';

class TestJournal {
  private text = '';
  private endOffset = 0;

  constructor(private readonly cap = 1_000_000) {}

  append(data: string) {
    this.text = (this.text + data).slice(-this.cap);
    this.endOffset += data.length;
    return this.endOffset;
  }

  read(fromOffset?: number, maxChars = Infinity) {
    const start = this.endOffset - this.text.length;
    const reset = fromOffset === undefined || fromOffset < start || fromOffset > this.endOffset;
    const offset = reset ? start : fromOffset;
    const data = this.text.slice(offset - start, offset - start + maxChars);
    return { data, endOffset: offset + data.length, reset };
  }
}

function windowChannel(id: number) {
  const events = new EventEmitter();
  const send = vi.fn<(channel: string, value: string | TerminalOutputBatch) => void>();
  const sender = Object.assign(events, { id, isDestroyed: () => false, send }) as unknown as WebContents;
  return { events, send, sender };
}

const pump = () => new Promise<void>(resolve => setImmediate(resolve));

describe('terminal output delivery', () => {
  it('only sends to subscribers, waits for parsed offsets, and orders natural close after the last batch', async () => {
    const delivery = new TerminalOutputDelivery(() => new TestJournal());
    const owner = windowChannel(1);
    const unrelated = windowChannel(2);
    delivery.open('session');
    delivery.append('session', '启动🙂');
    expect(delivery.start('session', owner.sender, 'owner')).toBe(true);
    await pump();
    expect(owner.send.mock.calls).toEqual([
      ['ssh-output-session', { data: '启动🙂', endOffset: 4, reset: true, gap: false, token: 'owner' }],
    ]);
    delivery.append('session', 'tail');
    delivery.close('session');
    delivery.ack('session', unrelated.sender, 'owner', 4);
    delivery.ack('session', owner.sender, 'stale', 4);
    delivery.ack('session', owner.sender, 'owner', 3);
    await pump();
    expect(owner.send).toHaveBeenCalledTimes(1);
    expect(unrelated.send).not.toHaveBeenCalled();

    delivery.ack('session', owner.sender, 'owner', 4);
    await pump();
    expect(owner.send).toHaveBeenLastCalledWith('ssh-output-session', {
      data: 'tail', endOffset: 8, reset: false, gap: false, token: 'owner',
    });
    delivery.ack('session', owner.sender, 'owner', 8);
    await pump();
    expect(owner.send).toHaveBeenLastCalledWith('ssh-closed-session', 'owner');
  });

  it('reattaches from a parsed offset and rejects an old generation after navigation or a remount', async () => {
    const delivery = new TerminalOutputDelivery(() => new TestJournal());
    const { sender, send, events } = windowChannel(3);
    delivery.open('session');
    delivery.append('session', 'first');
    delivery.start('session', sender, 'old', 0);
    await pump();
    events.emit('did-start-navigation', { isMainFrame: true, isSameDocument: false });
    delivery.append('session', 'second');
    await pump();
    expect(send).toHaveBeenCalledTimes(1);

    delivery.start('session', sender, 'next', 5);
    delivery.stop('session', sender, 'old');
    await pump();
    expect(send).toHaveBeenLastCalledWith('ssh-output-session', {
      data: 'second', endOffset: 11, reset: false, gap: false, token: 'next',
    });
    delivery.drop('session');
    expect(delivery.read('session')).toBeUndefined();
    expect(events.listenerCount('did-start-navigation')).toBe(0);
    expect(delivery.start('session', sender, 'closed')).toBe(false);
  });

  it('reports an exhausted replay horizon and only retains one outstanding batch per subscriber', async () => {
    const delivery = new TerminalOutputDelivery(() => new TestJournal(40_000));
    const { sender, send } = windowChannel(4);
    delivery.open('session');
    delivery.start('session', sender, 'token', 0);
    delivery.append('session', 'x'.repeat(32_768));
    await pump();
    for (let i = 0; i < 10; i++) delivery.append('session', 'y'.repeat(32_768));
    await pump();
    expect(send).toHaveBeenCalledTimes(1);

    delivery.ack('session', sender, 'token', 32_768);
    await pump();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith('ssh-output-session', {
      data: 'y'.repeat(32_768), endOffset: 11 * 32_768 - 40_000 + 32_768, reset: true, gap: true, token: 'token',
    });
  });

  it('limits outstanding output across windows per session and globally, releasing capacity on renderer exit', async () => {
    const delivery = new TerminalOutputDelivery(() => new TestJournal());
    const allWindows = Array.from({ length: 17 }, (_, i) => windowChannel(i));
    for (let i = 0; i < 17; i++) {
      delivery.open(`session-${i}`);
      delivery.append(`session-${i}`, 'x'.repeat(32_768));
      for (const { sender } of allWindows) delivery.start(`session-${i}`, sender, 'token', 0);
    }
    await pump();
    expect(allWindows.reduce((sum, { send }) => sum + send.mock.calls.length, 0)).toBe(256);
    expect(allWindows[16].send).not.toHaveBeenCalled();

    allWindows[0].events.emit('render-process-gone');
    await pump();
    expect(allWindows[16].send).toHaveBeenCalledTimes(16);
    expect(allWindows[0].events.listenerCount('render-process-gone')).toBe(0);
  });
});
