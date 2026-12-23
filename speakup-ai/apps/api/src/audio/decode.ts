import { spawn } from 'node:child_process';
import { AppError } from '../errors';

/** Every analysis step works on this: 16 kHz, one channel, samples from -1 to 1. */
export const SAMPLE_RATE = 16_000;
/** A little over the longest exercise. */
const MAX_SECONDS = 11 * 60;

export interface DecodedAudio {
  samples: Float32Array;
  durationMs: number;
}

function runFfmpeg(ffmpegPath: string, args: string[], input: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-nostdin', ...args], { stdio: ['pipe', 'pipe', 'pipe'] });
    const out: Buffer[] = [];
    let stderr = '';
    const timer = setTimeout(() => proc.kill('SIGKILL'), 60_000);
    proc.stdout.on('data', (c: Buffer) => out.push(c));
    proc.stderr.on('data', (c: Buffer) => (stderr = (stderr + c.toString()).slice(-2000)));
    proc.on('error', (err: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      if (err.code === 'ENOENT') console.error(`ffmpeg was not found at "${ffmpegPath}". Install it or set FFMPEG_PATH.`);
      reject(new AppError(500, 'INTERNAL', 'The server cannot read audio because ffmpeg is not installed.'));
    });
    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code === 0) return resolve(Buffer.concat(out));
      reject(new AppError(422, 'AUDIO_UNREADABLE', 'That recording could not be read. Please record it again.'));
      if (stderr) console.warn('ffmpeg:', stderr.trim());
    });
    // ffmpeg may close its input early on a corrupt file; the exit code already reports that.
    proc.stdin.on('error', () => undefined);
    proc.stdin.end(input);
  });
}

export async function decodeAudio(input: Buffer, ffmpegPath: string): Promise<DecodedAudio> {
  const raw = await runFfmpeg(ffmpegPath, ['-t', String(MAX_SECONDS), '-i', 'pipe:0', '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', 'pipe:1'], input).catch(async (err: unknown) => {
    // MP4/M4A files keep their index at the end, which a pipe cannot seek to. Retry from a real file.
    if (!(err instanceof AppError) || err.code !== 'AUDIO_UNREADABLE') throw err;
    const { mkdtemp, writeFile, rm } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const path = await import('node:path');
    const dir = await mkdtemp(path.join(tmpdir(), 'speakup-'));
    try {
      const file = path.join(dir, 'input');
      await writeFile(file, input, { mode: 0o600 });
      return await runFfmpeg(ffmpegPath, ['-t', String(MAX_SECONDS), '-i', file, '-vn', '-ac', '1', '-ar', String(SAMPLE_RATE), '-f', 's16le', 'pipe:1'], Buffer.alloc(0));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
  const samples = new Float32Array(raw.length >> 1);
  for (let i = 0; i < samples.length; i++) samples[i] = raw.readInt16LE(i * 2) / 32768;
  if (samples.length < SAMPLE_RATE / 10) throw new AppError(422, 'AUDIO_UNREADABLE', 'That recording was empty. Please record it again.');
  return { samples, durationMs: Math.round((samples.length / SAMPLE_RATE) * 1000) };
}

/** 16-bit PCM WAV, accepted by every speech service. */
export function encodeWav(samples: Float32Array, sampleRate = SAMPLE_RATE): Buffer {
  const buf = Buffer.alloc(44 + samples.length * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + samples.length * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(samples.length * 2, 40);
  for (let i = 0; i < samples.length; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i]!)) * 32767), 44 + i * 2);
  return buf;
}

/** Lossless and about half the size of WAV, so a ten-minute talk stays under hosted upload limits. */
export function encodeFlac(samples: Float32Array, ffmpegPath: string): Promise<Buffer> {
  return runFfmpeg(ffmpegPath, ['-f', 'wav', '-i', 'pipe:0', '-c:a', 'flac', '-f', 'flac', 'pipe:1'], encodeWav(samples));
}
