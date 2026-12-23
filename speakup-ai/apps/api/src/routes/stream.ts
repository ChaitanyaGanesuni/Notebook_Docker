import type { StreamEvent } from '@speakup/shared';
import type { Response } from 'express';
import { toAppError } from '../errors';

/** Long enough apart to be cheap, close enough that proxies and phones keep the connection open. */
const PING_MS = 10_000;

/** Sends events as one JSON object per line. Failures after the start arrive as an "error" event. */
export async function streamEvents(res: Response, events: AsyncGenerator<StreamEvent>): Promise<void> {
  res.status(200).set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  let open = true;
  res.on('close', () => (open = false));
  const send = (e: StreamEvent) => {
    if (open && !res.writableEnded) res.write(`${JSON.stringify(e)}\n`);
  };
  const ping = setInterval(() => send({ type: 'ping' }), PING_MS);
  try {
    for await (const e of events) {
      send(e);
      // Leaving the loop runs the generator's cleanup and releases the session.
      if (!open) break;
    }
  } catch (err) {
    const e = toAppError(err);
    if (e.code === 'INTERNAL') console.error('stream failed:', err);
    send({ type: 'error', code: e.code, message: e.message });
  } finally {
    clearInterval(ping);
    if (!res.writableEnded) res.end();
  }
}
