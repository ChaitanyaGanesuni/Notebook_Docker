import type { StreamEvent } from '@speakup/shared';

export interface Seen {
  method: string;
  path: string;
  json: Record<string, unknown> | null;
  /** Form fields; an uploaded recording appears as the text inside the file. */
  form: Record<string, string>;
  token: string | null;
}
export type Reply = { status?: number; json?: unknown; events?: StreamEvent[]; /** The connection drops after the last event. */ cut?: boolean; bytes?: string };
type Handler = Reply | ((s: Seen) => Reply | Promise<Reply>);

/** Stands in for the network under the real API client. */
class FakeServer {
  seen: Seen[] = [];
  offline = false;
  private routes: [string, RegExp, Handler[]][] = [];

  /** Several answers are used in turn; the last one stays. "*" matches one part of the path. */
  on(method: string, path: string, ...answers: Handler[]): this {
    const pattern = new RegExp(`^/v1${path.replace(/[?]/g, '\\?').replaceAll('*', '[^/]+')}$`);
    this.routes.unshift([method, pattern, answers]);
    return this;
  }
  calls = (method: string, path: RegExp) => this.seen.filter((s) => s.method === method && path.test(s.path));
  reset(): void {
    this.seen = [];
    this.routes = [];
    this.offline = false;
  }

  fetch = async (url: string, init: { method: string; headers: Record<string, string>; body?: FormData | string; signal?: AbortSignal }): Promise<unknown> => {
    await Promise.resolve();
    if (this.offline || init.signal?.aborted) throw new TypeError('Network request failed');
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const seen: Seen = { method: init.method, path: path.replace(/^\/v1/, ''), json: null, form: {}, token: init.headers.Authorization?.replace('Bearer ', '') ?? null };
    if (typeof init.body === 'string') seen.json = JSON.parse(init.body) as Record<string, unknown>;
    else if (init.body) for (const [k, v] of init.body.entries()) seen.form[k] = typeof v === 'string' ? v : await v.text();
    this.seen.push(seen);
    const route = this.routes.find(([m, p]) => m === init.method && p.test(path));
    const answers = route?.[2];
    const answer = answers && (answers.length > 1 ? answers.shift()! : answers[0]!);
    const r: Reply = answer ? await (typeof answer === 'function' ? answer(seen) : answer) : { status: 404, json: { error: { code: 'NOT_FOUND', message: `No answer for ${init.method} ${path}` } } };
    const status = r.status ?? (r.json === undefined && !r.events && r.bytes === undefined ? 204 : 200);
    const lines = (r.events ?? []).map((e) => new TextEncoder().encode(`${JSON.stringify(e)}\n`));
    return {
      ok: status < 400, status,
      headers: { get: () => (r.bytes === undefined ? 'application/json' : 'audio/wav') },
      json: async () => JSON.parse(JSON.stringify(r.json ?? null)) as unknown,
      text: async () => (typeof r.json === 'string' ? r.json : JSON.stringify(r.json)),
      arrayBuffer: async () => new TextEncoder().encode(r.bytes ?? '').buffer,
      body: r.events && {
        getReader: () => ({
          read: async () => {
            if (init.signal?.aborted) throw new Error('aborted');
            const value = lines.shift();
            if (!value && r.cut) throw new Error('connection reset');
            return { done: !value, value };
          },
          cancel: async () => undefined,
        }),
      },
    };
  };
}
export const server = new FakeServer();
export const problem = (status: number, code: string, message = code): Reply => ({ status, json: { error: { code, message } } });
