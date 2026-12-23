import type { ApiErrorBody, StreamEvent } from '@speakup/shared';
import { fetch as streamingFetch } from 'expo/fetch';
import type { AudioClip } from './localStore.types';
import { ndjson } from './ndjson';
import { appendClip } from './upload';

export class ApiError extends Error {
  constructor(readonly code: string, message: string, readonly status = 0) {
    super(message);
  }
}
/** Failures that mean "the server was not reached", as opposed to "the server said no". */
export const isOffline = (e: unknown): boolean => e instanceof ApiError && e.code === 'OFFLINE';
export const messageOf = (e: unknown): string => (e instanceof Error ? e.message : 'Something went wrong. Try again.');

type Fields = Record<string, string | number | undefined>;
const OFFLINE_MESSAGE = 'Cannot reach your SpeakUp server. Check your connection and that the server is running.';

/** Every request to the server goes through here. Holds the address and token, and reports whether the server is reachable. */
class ApiClient {
  baseUrl = '';
  token: string | null = null;
  onSignedOut: () => void = () => undefined;
  private reachable = true;
  private readonly listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  isReachable = () => this.reachable;
  private setReachable(v: boolean) {
    if (v === this.reachable) return;
    this.reachable = v;
    this.listeners.forEach((fn) => fn());
  }

  url = (path: string) => `${this.baseUrl}/v1${path}`;
  authHeaders = (): Record<string, string> => (this.token ? { Authorization: `Bearer ${this.token}` } : {});

  private async send(method: string, path: string, o: { json?: unknown; form?: FormData; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<Response> {
    const token = this.token;
    const limit = new AbortController();
    const timer = setTimeout(() => limit.abort(), o.timeoutMs ?? 20_000);
    const stop = () => limit.abort();
    o.signal?.addEventListener('abort', stop);
    let res: Response;
    try {
      res = (await streamingFetch(this.url(path), {
        method,
        headers: { ...this.authHeaders(), ...(o.json !== undefined ? { 'Content-Type': 'application/json' } : {}) },
        body: o.form ?? (o.json !== undefined ? JSON.stringify(o.json) : undefined),
        signal: limit.signal,
      })) as unknown as Response;
    } catch {
      if (o.signal?.aborted) throw new ApiError('ABORTED', 'Cancelled.');
      this.setReachable(false);
      throw new ApiError('OFFLINE', OFFLINE_MESSAGE);
    } finally {
      // The caller's signal stays connected, so a stream can be cancelled for as long as it runs.
      clearTimeout(timer);
    }
    this.setReachable(true);
    if (res.ok) return res;
    const body = (await res.json().catch(() => null)) as ApiErrorBody | null;
    const error = new ApiError(body?.error?.code ?? 'INTERNAL', body?.error?.message ?? `The server answered with an error (${res.status}).`, res.status);
    // A late answer to a request from before the last sign-in must not end the new one.
    if (res.status === 401 && token && token === this.token) this.onSignedOut();
    throw error;
  }

  async json<T>(method: string, path: string, json?: unknown): Promise<T> {
    const res = await this.send(method, path, { json });
    return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
  }
  get = <T>(path: string) => this.json<T>('GET', path);

  async bytes(method: 'GET' | 'POST', path: string, json?: unknown, signal?: AbortSignal): Promise<{ data: ArrayBuffer; mime: string }> {
    const res = await this.send(method, path, { json, signal, timeoutMs: 60_000 });
    return { data: await res.arrayBuffer(), mime: res.headers.get('content-type') ?? 'audio/wav' };
  }
  async text(path: string): Promise<string> {
    return (await this.send('GET', path, { timeoutMs: 60_000 })).text();
  }

  private async form(fields: Fields, clip?: AudioClip): Promise<FormData> {
    const form = new FormData();
    for (const [k, v] of Object.entries(fields)) if (v !== undefined) form.append(k, String(v));
    if (clip) await appendClip(form, clip);
    return form;
  }
  async upload<T>(path: string, fields: Fields, clip?: AudioClip): Promise<T> {
    return (await (await this.send('POST', path, { form: await this.form(fields, clip), timeoutMs: 120_000 })).json()) as T;
  }

  /** Yields events as they arrive. An "error" event is thrown as an ApiError. */
  async *stream(path: string, body: { json?: unknown; fields?: Fields; clip?: AudioClip }, signal?: AbortSignal): AsyncGenerator<StreamEvent> {
    const res = await this.send('POST', path, { json: body.fields ? undefined : (body.json ?? {}), form: body.fields ? await this.form(body.fields, body.clip) : undefined, signal, timeoutMs: 120_000 });
    if (!res.body) throw new ApiError('OFFLINE', OFFLINE_MESSAGE);
    try {
      for await (const event of ndjson<StreamEvent>(res.body)) {
        if (event.type === 'error') throw new ApiError(event.code, event.message);
        if (event.type !== 'ping') yield event;
      }
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (signal?.aborted) throw new ApiError('ABORTED', 'Cancelled.');
      this.setReachable(false);
      throw new ApiError('OFFLINE', 'The connection to your server was lost.');
    }
  }
}

export const api = new ApiClient();
