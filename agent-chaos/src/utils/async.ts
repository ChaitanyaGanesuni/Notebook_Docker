import { setTimeout as delay } from 'node:timers/promises';

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return delay(ms, undefined, signal ? { signal } : undefined);
}

/** Runs `worker` over `items` with at most `limit` in flight. Results keep input order. */
export async function mapPool<T, R>(
  items: readonly T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  let failed = false;
  const lane = async (): Promise<void> => {
    while (cursor < items.length && !failed) {
      const index = cursor++;
      try {
        results[index] = await worker(items[index] as T, index);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, lane));
  return results;
}

export class TimeoutError extends Error {
  constructor(readonly ms: number) {
    super(`no reply within ${ms / 1000}s`);
    this.name = 'TimeoutError';
  }
}

/** Enforces a deadline even when the task ignores its AbortSignal. */
export async function withDeadline<T>(
  ms: number,
  parent: AbortSignal,
  task: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  parent.throwIfAborted();
  const controller = new AbortController();
  let rejectDeadline!: (reason: unknown) => void;
  const deadline = new Promise<never>((_, reject) => (rejectDeadline = reject));
  const onAbort = (): void => {
    controller.abort(parent.reason);
    rejectDeadline(parent.reason);
  };
  const timer = setTimeout(() => {
    const error = new TimeoutError(ms);
    controller.abort(error);
    rejectDeadline(error);
  }, ms);
  parent.addEventListener('abort', onAbort, { once: true });
  try {
    return await Promise.race([task(controller.signal), deadline]);
  } finally {
    clearTimeout(timer);
    parent.removeEventListener('abort', onAbort);
  }
}
