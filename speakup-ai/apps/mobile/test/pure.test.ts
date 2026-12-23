import { lineSegments, niceMax } from '@/charts';
import { ndjson } from '@/lib/ndjson';
import { normalizeServerUrl } from '@/lib/serverUrl';
import { createSentenceBuffer } from '@/voice/sentences';
import { createVoiceGate, loudness } from '@/voice/voiceGate';

const bytes = (chunks: Uint8Array[]) => new ReadableStream<Uint8Array>({ start: (c) => { chunks.forEach((x) => c.enqueue(x)); c.close(); } });
const collect = async <T>(it: AsyncIterable<T>) => {
  const out: T[] = [];
  for await (const x of it) out.push(x);
  return out;
};

describe('events from the server', () => {
  it('reads events split at any byte, even inside a character', async () => {
    const whole = new TextEncoder().encode('{"type":"delta","text":"café ☕"}\n{"type":"ping"}\n');
    for (const at of [1, 25, 29, 31, 34]) expect(await collect(ndjson(bytes([whole.slice(0, at), whole.slice(at)])))).toEqual([{ type: 'delta', text: 'café ☕' }, { type: 'ping' }]);
  });
});

describe('server address', () => {
  it.each([
    ['192.168.1.20:4000', 'http://192.168.1.20:4000'],
    [' https://speak.example.com/ ', 'https://speak.example.com'],
    ['https://home.example.com/speakup/', 'https://home.example.com/speakup'],
  ])('turns %s into %s', (typed, url) => expect(normalizeServerUrl(typed)).toBe(url));
  it('refuses what is not an address', () => {
    expect(normalizeServerUrl('')).toBeNull();
    expect(normalizeServerUrl('not an address')).toBeNull();
    expect(normalizeServerUrl('ftp://example.com')).toBeNull();
  });
});

describe('sentences for the voice', () => {
  it('releases each sentence as soon as it is complete, whatever the pieces', () => {
    const text = 'Hi Alex! How did the release go? It took 2.5 hours, right.';
    for (const size of [1, 3, 7, 100]) {
      const b = createSentenceBuffer();
      const out: string[] = [];
      for (let i = 0; i < text.length; i += size) out.push(...b.push(text.slice(i, i + size)));
      out.push(...b.flush());
      expect(out.join(' ')).toBe(text);
      expect(out.length).toBeGreaterThan(1);
      expect(out.some((s) => s.endsWith('2.'))).toBe(false);
    }
  });
});

describe('voice gate', () => {
  /** 80 ms readings, as the microphone gives them. */
  const run = (levels: number[]) => {
    const gate = createVoiceGate();
    return levels.map((db, i) => gate(db, 1000 + i * 80));
  };
  it('hears a voice above a quiet room and measures the silence after it', () => {
    const r = run([...Array(10).fill(-60), ...Array(10).fill(-25), ...Array(25).fill(-60)]);
    expect(r.slice(0, 10).some((x) => x.voiced)).toBe(false);
    expect(r[15]!.voiced).toBe(true);
    expect(r.at(-1)!.silentMs).toBe(25 * 80);
  });
  it('ignores a single knock and steady noise', () => {
    expect(run([-60, -60, -20, -60, -60]).some((x) => x.voiced)).toBe(false);
    // A fan switched on before the recording: loud, but level.
    expect(run(Array(80).fill(-38)).slice(-10).some((x) => x.voiced)).toBe(false);
  });
  it('never reports silence before anything was said', () => expect(run(Array(100).fill(-60)).every((x) => x.silentMs === 0)).toBe(true));
  it('keeps the drawn level between 0 and 1', () => expect([loudness(-160), loudness(0)]).toEqual([0, 1]));
});

describe('charts', () => {
  it('picks a round top of the scale', () => expect([0, 0.7, 3, 7, 12, 23, 180].map(niceMax)).toEqual([1, 1, 5, 10, 20, 25, 200]));
  it('breaks the line on days without practice', () => {
    const p = (x: number) => ({ x, y: 1 });
    expect(lineSegments([null, p(1), p(2), null, p(4), null])).toEqual([[p(1), p(2)], [p(4)]]);
  });
});
