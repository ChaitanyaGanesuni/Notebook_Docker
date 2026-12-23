import { CouncilError } from "./errors";

/** Caps how many calls run at once and how many start per minute, per provider account. */
export class CallLimiter {
  private active = 0;
  private starts: number[] = [];
  private queue: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly maxConcurrent: number,
    private readonly maxPerMinute: number,
  ) {}

  async run<T>(signal: AbortSignal, task: () => Promise<T>): Promise<T> {
    await this.acquire(signal);
    try {
      return await task();
    } finally {
      this.active--;
      this.pump();
    }
  }

  private acquire(signal: AbortSignal): Promise<void> {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(new CouncilError("aborted", "The request was stopped."));
      const start = () => {
        signal.removeEventListener("abort", onAbort);
        resolve();
      };
      const onAbort = () => {
        this.queue = this.queue.filter((entry) => entry !== start);
        reject(new CouncilError("aborted", "The request was stopped."));
      };
      signal.addEventListener("abort", onAbort, { once: true });
      this.queue.push(start);
      this.pump();
    });
  }

  private pump(): void {
    const now = Date.now();
    this.starts = this.starts.filter((at) => now - at < 60_000);
    while (this.queue.length > 0 && this.active < this.maxConcurrent && this.starts.length < this.maxPerMinute) {
      this.active++;
      this.starts.push(now);
      this.queue.shift()!();
    }
    if (this.queue.length > 0 && this.active < this.maxConcurrent && !this.timer) {
      const wait = Math.max(50, 60_000 - (now - this.starts[0]));
      this.timer = setTimeout(() => {
        this.timer = null;
        this.pump();
      }, wait);
      this.timer.unref?.();
    }
  }
}

const shared = globalThis as unknown as { __councilLimiters?: Map<string, CallLimiter> };
const limiters = (shared.__councilLimiters ??= new Map());

export function limiterFor(key: string, defaults: { concurrent: number; perMinute: number }): CallLimiter {
  let limiter = limiters.get(key);
  if (!limiter) {
    const env = (name: string, fallback: number) => {
      const n = Number(process.env[name]);
      return Number.isInteger(n) && n > 0 ? n : fallback;
    };
    limiter = new CallLimiter(env("LLM_MAX_CONCURRENT", defaults.concurrent), env("LLM_MAX_PER_MINUTE", defaults.perMinute));
    limiters.set(key, limiter);
  }
  return limiter;
}
