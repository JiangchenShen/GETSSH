import type { WebContents } from 'electron';
import type { TerminalOutputBatch } from '../../../src/types/ipc';
import { getRustCorePath } from '../utils/rustCorePath';

const BATCH_CHARS = 32 * 1024; // At most 64 KiB of UTF-16 payload.
const IN_FLIGHT_LIMIT = 16 * 1024 * 1024;
const SESSION_IN_FLIGHT_LIMIT = 1024 * 1024;

interface Replay {
  data: string;
  endOffset: number;
  reset: boolean;
}

interface Journal {
  append(data: string): number;
  read(fromOffset?: number, maxChars?: number): Replay;
}

interface OutputSession {
  id: string;
  journal: Journal;
  closed: boolean;
  inFlightBytes: number;
  subscribers: Map<number, Subscription>;
}

interface Subscription {
  session: OutputSession;
  sender: WebContents;
  senderId: number;
  token: string;
  offset: number | undefined;
  inFlight?: { endOffset: number; bytes: number };
  closeSent?: boolean;
}

export class TerminalOutputDelivery {
  private readonly sessions = new Map<string, OutputSession>();
  private readonly pending = new Set<Subscription>();
  private readonly watching = new Map<WebContents, { subscriptions: Set<Subscription>; dispose: () => void }>();
  private inFlightBytes = 0;
  private pumpScheduled = false;

  constructor(private readonly createJournal: () => Journal | undefined) {}

  open(id: string) {
    const journal = this.createJournal();
    if (journal) this.sessions.set(id, { id, journal, closed: false, inFlightBytes: 0, subscribers: new Map() });
  }

  append(id: string, data: string): boolean {
    const session = this.sessions.get(id);
    if (!session) return false;
    if (!session.closed) {
      session.journal.append(data);
      for (const sub of session.subscribers.values()) this.enqueue(sub);
    }
    return true;
  }

  read(id: string, fromOffset?: number): Replay | undefined {
    return this.sessions.get(id)?.journal.read(fromOffset);
  }

  close(id: string): boolean {
    const session = this.sessions.get(id);
    if (!session) return false;
    session.closed = true;
    for (const sub of session.subscribers.values()) this.enqueue(sub);
    return true;
  }

  drop(id: string) {
    const session = this.sessions.get(id);
    if (!session) return;
    this.sessions.delete(id);
    for (const sub of session.subscribers.values()) this.remove(sub);
  }

  start(id: string, sender: WebContents, token: string, fromOffset?: number): boolean {
    const session = this.sessions.get(id);
    if (!session || sender.isDestroyed()) return false;
    const senderId = sender.id;
    const previous = session.subscribers.get(senderId);
    if (previous) this.remove(previous);
    const sub = { session, sender, senderId, token, offset: fromOffset };
    session.subscribers.set(senderId, sub);
    this.watch(sub);
    this.enqueue(sub);
    return true;
  }

  ack(id: string, sender: WebContents, token: string, endOffset: number) {
    const sub = this.sessions.get(id)?.subscribers.get(sender.id);
    if (sub?.token !== token || sub.inFlight?.endOffset !== endOffset || sub.sender !== sender) return;
    this.release(sub);
    sub.offset = endOffset;
    this.enqueue(sub);
    this.schedulePump();
  }

  stop(id: string, sender: WebContents, token: string) {
    const sub = this.sessions.get(id)?.subscribers.get(sender.id);
    if (sub?.token === token && sub.sender === sender) this.remove(sub);
  }

  private watch(sub: Subscription) {
    const { sender } = sub;
    const watch = this.watching.get(sender);
    if (watch) {
      watch.subscriptions.add(sub);
      return;
    }
    const subscriptions = new Set([sub]);
    const clear = () => {
      for (const subscription of subscriptions) this.remove(subscription);
    };
    const navigate = (details: Electron.Event<Electron.WebContentsDidStartNavigationEventParams>) => {
      if (details.isMainFrame && !details.isSameDocument) clear();
    };
    sender.on('destroyed', clear);
    sender.on('render-process-gone', clear);
    sender.on('did-start-navigation', navigate);
    this.watching.set(sender, { subscriptions, dispose: () => {
      sender.removeListener('destroyed', clear);
      sender.removeListener('render-process-gone', clear);
      sender.removeListener('did-start-navigation', navigate);
    } });
  }

  private remove(sub: Subscription) {
    const { session, sender, senderId } = sub;
    session.subscribers.delete(senderId);
    this.pending.delete(sub);
    this.release(sub);
    const watch = this.watching.get(sender);
    watch?.subscriptions.delete(sub);
    if (watch?.subscriptions.size === 0) {
      watch.dispose();
      this.watching.delete(sender);
    }
    this.schedulePump();
  }

  private release(sub: Subscription) {
    if (!sub.inFlight) return;
    this.inFlightBytes -= sub.inFlight.bytes;
    sub.session.inFlightBytes -= sub.inFlight.bytes;
    sub.inFlight = undefined;
  }

  private enqueue(sub: Subscription) {
    if (sub.inFlight || sub.closeSent) return;
    this.pending.add(sub);
    this.schedulePump();
  }

  private schedulePump() {
    if (this.pumpScheduled || !this.pending.size || IN_FLIGHT_LIMIT - this.inFlightBytes < 4) return;
    this.pumpScheduled = true;
    setImmediate(() => {
      this.pumpScheduled = false;
      this.pump();
    });
  }

  private pump() {
    for (const sub of this.pending) {
      const globalChars = (IN_FLIGHT_LIMIT - this.inFlightBytes) / 2;
      // Leave space for a complete UTF-16 surrogate pair.
      if (globalChars < 2) break;
      const { session, sender, token, offset } = sub;
      const maxChars = Math.min(BATCH_CHARS, globalChars, (SESSION_IN_FLIGHT_LIMIT - session.inFlightBytes) / 2);
      if (maxChars < 2) continue;
      this.pending.delete(sub);
      if (sender.isDestroyed()) {
        this.remove(sub);
        continue;
      }
      try {
        const batch = session.journal.read(offset, maxChars);
        if (batch.data || (offset !== undefined && batch.reset)) {
          const bytes = batch.data.length * 2;
          sub.inFlight = { endOffset: batch.endOffset, bytes };
          this.inFlightBytes += bytes;
          session.inFlightBytes += bytes;
          const gap = batch.reset && batch.endOffset - batch.data.length > (offset ?? 0);
          sender.send(`ssh-output-${session.id}`, { ...batch, token, gap } satisfies TerminalOutputBatch);
        } else if (session.closed) {
          sub.closeSent = true;
          sender.send(`ssh-closed-${session.id}`, token);
        }
      } catch (error) {
        this.remove(sub);
        console.warn('[TerminalOutput] Could not deliver terminal output:', error);
      }
    }
  }
}

let JournalClass: (new () => Journal) | null | undefined;
export const terminalOutputDelivery = new TerminalOutputDelivery(() => {
  if (process.env.GETSSH_NATIVE_TERMINAL_OUTPUT !== '1') return;
  if (JournalClass === undefined) {
    try {
      const { TerminalOutputJournal } = require(getRustCorePath('tidal-engine'));
      JournalClass = typeof TerminalOutputJournal === 'function' ? TerminalOutputJournal : null;
    } catch {
      JournalClass = null;
    }
    if (!JournalClass) console.warn('[TerminalOutput] Native journal unavailable. Using the existing output path.');
  }
  if (JournalClass) return new JournalClass();
});
