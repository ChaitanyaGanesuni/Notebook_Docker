import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

export interface Seen {
  path: string;
  headers: IncomingMessage['headers'];
  body: string;
}
export type Reply = { status?: number; json?: unknown; text?: string; sse?: string[]; bytes?: Buffer; type?: string; hang?: boolean };

/** A real HTTP server standing in for a hosted provider, so adapters are tested over the wire. */
export class FakeUpstream {
  readonly seen: Seen[] = [];
  private readonly queue = new Map<string, Reply[]>();
  private readonly standing = new Map<string, (s: Seen) => Reply>();
  private server!: Server;
  url = '';

  async start(): Promise<this> {
    this.server = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const path = req.url!.split('?')[0]!;
        const seen = { path, headers: req.headers, body: Buffer.concat(chunks).toString('latin1') };
        this.seen.push(seen);
        const reply = this.queue.get(path)?.shift() ?? this.standing.get(path)?.(seen) ?? { status: 404, text: 'no stub' };
        if (reply.hang) return;
        if (reply.sse) {
          res.writeHead(reply.status ?? 200, { 'content-type': 'text/event-stream' });
          for (const e of reply.sse) res.write(e);
          return void res.end();
        }
        res.writeHead(reply.status ?? 200, { 'content-type': reply.type ?? (reply.json !== undefined ? 'application/json' : 'text/plain') });
        res.end(reply.bytes ?? (reply.json !== undefined ? JSON.stringify(reply.json) : (reply.text ?? '')));
      });
    });
    await new Promise<void>((r) => this.server.listen(0, '127.0.0.1', r));
    this.url = `http://127.0.0.1:${(this.server.address() as AddressInfo).port}`;
    return this;
  }
  /** Used once each, in order, before the standing answer. */
  next(path: string, ...replies: Reply[]): void {
    this.queue.set(path, [...(this.queue.get(path) ?? []), ...replies]);
  }
  always(path: string, reply: Reply | ((s: Seen) => Reply)): void {
    this.standing.set(path, typeof reply === 'function' ? reply : () => reply);
  }
  reset(): void {
    this.seen.length = 0;
    this.queue.clear();
    this.standing.clear();
  }
  stop(): Promise<void> {
    this.server.closeAllConnections();
    return new Promise((r) => this.server.close(() => r()));
  }
}

export const chatJson = (content: unknown): Reply => ({ json: { choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] } });
export const chatStream = (...pieces: string[]): Reply => ({ sse: [...pieces.map((content) => `data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`), 'data: [DONE]\n\n'] });
/** Answers streamed chat with a line and JSON requests with an object. */
export const chat = (line: string, object: unknown) => (s: Seen): Reply => (JSON.parse(s.body).stream ? chatStream(...line.split(/(?<= )/)) : chatJson(object));
