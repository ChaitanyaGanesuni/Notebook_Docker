/** Fixed-window request limits, held in memory per server process. */
const shared = globalThis as unknown as { __councilWindows?: Map<string, { count: number; resetAt: number }> };
const windows = (shared.__councilWindows ??= new Map());

export interface RateResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function hitLimit(key: string, max: number, windowMs: number, now = Date.now()): RateResult {
  if (windows.size > 5000) {
    for (const [k, w] of windows) if (w.resetAt <= now) windows.delete(k);
  }
  const current = windows.get(key);
  if (!current || current.resetAt <= now) {
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }
  current.count++;
  return {
    allowed: current.count <= max,
    retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
  };
}
