/** One JSON value per line, decoded as chunks arrive. A chunk can end in the middle of a line or of a character. */
export async function* ndjson<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let rest = '';
  let finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      rest += value ? decoder.decode(value, { stream: true }) : '';
      const lines = rest.split('\n');
      rest = lines.pop()!;
      for (const line of lines) if (line.trim()) yield JSON.parse(line) as T;
      if (done) {
        finished = true;
        break;
      }
    }
    if (rest.trim()) yield JSON.parse(rest) as T;
  } finally {
    if (!finished) await reader.cancel().catch(() => undefined);
  }
}
