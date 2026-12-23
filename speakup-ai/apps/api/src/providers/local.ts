import { createRequire } from 'node:module';
import type { TimedWord } from '@speakup/shared';
import { encodeWav, SAMPLE_RATE, type DecodedAudio } from '../audio/decode';
import { providerError } from './http';
import type { Speech, SttProvider, Transcript, TtsProvider } from './types';

/** Runs jobs one at a time: the models already use every CPU core. */
class Queue {
  private tail: Promise<unknown> = Promise.resolve();
  run<T>(job: () => Promise<T>): Promise<T> {
    const next = this.tail.then(job, job);
    this.tail = next.catch(() => undefined);
    return next;
  }
}

type WhisperPipeline = (audio: Float32Array, opts: object) => Promise<{ text: string; chunks?: { text: string; timestamp: [number, number | null] }[] }>;

/** Whisper inside this process: free, private, no key. Needs the optional @huggingface/transformers package. */
export class LocalWhisper implements SttProvider {
  readonly id = 'local';
  readonly label = 'Whisper on this server';
  readonly runsOn = 'THIS_SERVER' as const;
  private pipe?: Promise<WhisperPipeline>;
  private readonly queue = new Queue();

  constructor(readonly model: string, private readonly cacheDir: string) {}

  private load(): Promise<WhisperPipeline> {
    this.pipe ??= (async () => {
      const { env, pipeline } = await import('@huggingface/transformers');
      env.cacheDir = this.cacheDir;
      return (await pipeline('automatic-speech-recognition', this.model, { dtype: 'q8', device: 'cpu' })) as unknown as WhisperPipeline;
    })();
    this.pipe.catch(() => (this.pipe = undefined));
    return this.pipe;
  }

  /** Downloads and loads the model ahead of the first recording. */
  async warmUp(): Promise<void> {
    await this.load();
  }

  async transcribe(audio: DecodedAudio): Promise<Transcript> {
    try {
      const pipe = await this.load();
      const long = audio.samples.length > 29 * SAMPLE_RATE;
      const out = await this.queue.run(() => pipe(audio.samples, { return_timestamps: 'word', ...(long ? { chunk_length_s: 29, stride_length_s: 5 } : {}) }));
      const words: TimedWord[] = (out.chunks ?? [])
        .map((c) => ({ text: c.text.trim(), startMs: Math.round(c.timestamp[0] * 1000), endMs: Math.round((c.timestamp[1] ?? c.timestamp[0]) * 1000) }))
        .filter((w) => w.text);
      return { text: out.text.replace(/\s+/g, ' ').trim(), words, confidence: null };
    } catch (err) {
      console.error('[local whisper]', (err as Error).message);
      throw providerError(this.id, this.label, 'UNREACHABLE');
    }
  }
}

interface Kokoro {
  generate(text: string, opts: { voice: string; speed: number }): Promise<{ audio: Float32Array; sampling_rate: number }>;
}

/** A small neural voice inside this process: free, private, no key. Needs the optional kokoro-js package. */
export class LocalKokoro implements TtsProvider {
  readonly id = 'local';
  readonly label = 'Kokoro voice on this server';
  readonly runsOn = 'THIS_SERVER' as const;
  readonly model = 'onnx-community/Kokoro-82M-v1.0-ONNX';
  private tts?: Promise<Kokoro>;
  private readonly queue = new Queue();

  constructor(private readonly voice: string, private readonly cacheDir: string) {}

  private load(): Promise<Kokoro> {
    this.tts ??= (async () => {
      // Loaded with require on purpose. The package finds its voice files through __dirname, and Prisma's generated
      // client sets a global __dirname that its ES module build would pick up instead.
      const require = createRequire(import.meta.url);
      const { env } = require('@huggingface/transformers') as typeof import('@huggingface/transformers');
      env.cacheDir = this.cacheDir;
      const { KokoroTTS } = require('kokoro-js') as typeof import('kokoro-js');
      return (await KokoroTTS.from_pretrained(this.model, { dtype: 'q8', device: 'cpu' })) as unknown as Kokoro;
    })();
    this.tts.catch(() => (this.tts = undefined));
    return this.tts;
  }

  /** Speaks one word, so that "ready" means it can speak and not only that the model file loaded. */
  async warmUp(): Promise<void> {
    await this.synthesize('Hello.');
  }

  async synthesize(text: string, opts?: { slow?: boolean }): Promise<Speech> {
    try {
      const tts = await this.load();
      const out = await this.queue.run(() => tts.generate(text, { voice: this.voice, speed: opts?.slow ? 0.7 : 1 }));
      return { audio: encodeWav(out.audio, out.sampling_rate), mime: 'audio/wav' };
    } catch (err) {
      console.error('[local kokoro]', (err as Error).message);
      throw providerError(this.id, this.label, 'UNREACHABLE');
    }
  }
}
