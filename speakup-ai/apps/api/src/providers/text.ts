/** Removes <think>…</think> blocks that some open models put in front of the answer, across chunk boundaries. */
export async function* withoutThinking(chunks: AsyncIterable<string>): AsyncIterable<string> {
  const OPEN = '<think>';
  const CLOSE = '</think>';
  let buffer = '';
  let inside = false;
  let started = false;
  const heldBack = (s: string, tag: string) => {
    for (let n = Math.min(tag.length - 1, s.length); n > 0; n--) if (tag.startsWith(s.slice(-n))) return n;
    return 0;
  };
  for await (const chunk of chunks) {
    buffer += chunk;
    for (;;) {
      const tag = inside ? CLOSE : OPEN;
      const at = buffer.indexOf(tag);
      if (at >= 0) {
        const before = buffer.slice(0, at);
        buffer = buffer.slice(at + tag.length);
        if (!inside && before) yield before;
        inside = !inside;
        continue;
      }
      const keep = heldBack(buffer, tag);
      const ready = buffer.slice(0, buffer.length - keep);
      buffer = buffer.slice(buffer.length - keep);
      if (!inside) {
        const out = started ? ready : ready.trimStart();
        if (out) {
          started = true;
          yield out;
        }
      }
      break;
    }
  }
  if (!inside && buffer) yield buffer;
}

/** The first complete JSON object in a reply that may be wrapped in prose or a code fence. */
export function extractJson(reply: string): unknown {
  const text = reply.replace(/<think>[\s\S]*?<\/think>/g, '');
  for (let start = text.indexOf('{'); start >= 0; start = text.indexOf('{', start + 1)) {
    let depth = 0;
    let inString = false;
    for (let i = start; i < text.length; i++) {
      const c = text[i];
      if (inString) {
        if (c === '\\') i++;
        else if (c === '"') inString = false;
      } else if (c === '"') inString = true;
      else if (c === '{') depth++;
      else if (c === '}' && --depth === 0) {
        try {
          return JSON.parse(text.slice(start, i + 1));
        } catch {
          break;
        }
      }
    }
  }
  throw new SyntaxError('No JSON object in the reply');
}

/** Lines of an event stream, however the network splits them. */
export async function* sseData(body: ReadableStream<Uint8Array>): AsyncIterable<string> {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    buffer += decoder.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, nl).trim();
      buffer = buffer.slice(nl + 1);
      if (line.startsWith('data:')) yield line.slice(5).trim();
    }
  }
  const rest = buffer.trim();
  if (rest.startsWith('data:')) yield rest.slice(5).trim();
}
