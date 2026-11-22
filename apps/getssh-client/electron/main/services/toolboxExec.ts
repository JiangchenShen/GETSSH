import { stripVTControlCharacters } from 'node:util';
import type { Client, ClientChannel } from 'ssh2';
import type { ToolboxOutputFields } from '../../../src/types/toolbox';

const MAX_STREAM_BYTES = 64 * 1024;
const EXEC_TIMEOUT_MS = 60_000;

function plainText(value: string): string {
  return stripVTControlCharacters(value).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/g, '');
}

function boundedStream() {
  const chunks: Buffer[] = [];
  let remaining = MAX_STREAM_BYTES;
  let truncated = false;
  return {
    append(chunk: Buffer) {
      if (chunk.length > remaining) truncated = true;
      if (remaining === 0) return;
      const part = chunk.subarray(0, remaining);
      chunks.push(Buffer.from(part));
      remaining -= part.length;
    },
    text: () => plainText(Buffer.concat(chunks).toString('utf8')),
    wasTruncated: () => truncated,
  };
}

/** A non-interactive SSH command with independent, bounded output and a deadline. */
export function runToolboxExec(client: Client, command: string, signal: AbortSignal): Promise<ToolboxOutputFields> {
  return new Promise(resolve => {
    const stdout = boundedStream();
    const stderr = boundedStream();
    let channel: ClientChannel | undefined;
    let exitCode: number | null = null;
    let exitError: string | undefined;
    let finished = false;

    const finish = (error?: string, close = false) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      if (close) closeChannel();
      resolve({
        stdout: stdout.text(),
        stderr: stderr.text(),
        exitCode,
        truncated: stdout.wasTruncated() || stderr.wasTruncated(),
        ...(error ? { error: plainText(error.slice(0, 500)) } : {}),
      });
    };
    const closeChannel = () => {
      try { channel?.close(); } catch { /* The peer may already have closed it. */ }
    };
    const abort = () => finish('SSH command cancelled', true);
    const timer = setTimeout(() => finish('SSH command timed out', true), EXEC_TIMEOUT_MS);
    timer.unref();

    if (signal.aborted) {
      abort();
      return;
    }
    signal.addEventListener('abort', abort, { once: true });
    try {
      client.exec(command, { pty: false }, (error, stream) => {
        if (error) {
          finish(error.message);
          return;
        }
        channel = stream;
        stream.on('error', (cause: Error) => finish(cause.message, true));
        stream.stderr.on('error', (cause: Error) => finish(cause.message, true));
        if (finished) {
          closeChannel();
          return;
        }
        stream.on('data', (chunk: Buffer) => {
          if (!finished) stdout.append(chunk);
        });
        stream.stderr.on('data', (chunk: Buffer) => {
          if (!finished) stderr.append(chunk);
        });
        stream.on('exit', (code: number | null, signalName?: string) => {
          if (typeof code === 'number') exitCode = code;
          else if (signalName) exitError = `Remote command terminated by ${signalName}`;
        });
        stream.on('close', () => finish(exitError ?? (exitCode === null ? 'SSH server did not report an exit status' : undefined)));
        stream.end();
      });
    } catch (error) {
      finish(error instanceof Error ? error.message : String(error), true);
    }
  });
}
