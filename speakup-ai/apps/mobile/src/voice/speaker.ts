import * as Speech from 'expo-speech';
import { api, ApiError } from '@/lib/api';
import { deviceSettings } from '@/lib/settings';
import { saveSound } from './clipFile';
import { play, type Playing } from './playback';

export interface Utterance {
  push(sentence: string): void;
  /** Call after the last sentence. Resolves when the voice stops; audible is false if nothing could be heard. */
  finish(): Promise<{ endedAt: number; audible: boolean }>;
  cancel(): void;
}

/** Until the server has said whether it has a voice, assume so: each sentence it cannot speak goes to the device anyway. */
let serverHasVoice = true;
export const setServerVoice = (available: boolean) => void (serverHasVoice = available);
export const usesServerVoice = () => {
  const { voice } = deviceSettings();
  return voice === 'server' || (voice === 'auto' && serverHasVoice);
};

function speakOnDevice(text: string, rate: number, onStart: () => void): Playing {
  let settle: (heard: boolean) => void = () => undefined;
  const done = new Promise<boolean>((resolve) => (settle = resolve));
  // Some phones and browsers have no English voice and never call back.
  const silent = setTimeout(() => settle(false), 3500);
  const longest = setTimeout(() => settle(true), 4000 + (text.length * 110) / rate);
  void done.then(() => {
    clearTimeout(silent);
    clearTimeout(longest);
  });
  Speech.speak(text, {
    language: 'en-US',
    rate,
    onStart: () => {
      clearTimeout(silent);
      onStart();
    },
    onDone: () => settle(true),
    onStopped: () => settle(false),
    onError: () => settle(false),
  });
  return {
    done,
    stop: () => {
      settle(false);
      void Speech.stop();
    },
  };
}

/** A device voice does not say how long it will take. About 14 characters a second is close enough to follow along. */
const estimateMs = (text: string, rate: number) => (text.length * 70) / rate;

/** Speaks sentences one after another. The next clip is fetched while the current one plays. */
export function createUtterance(o: { onStart?: () => void; /** Each sentence as it becomes audible, with how long it will take. */ onSentence?: (text: string, ms: number) => void; slow?: boolean } = {}): Utterance {
  const { voiceRate } = deviceSettings();
  const rate = o.slow ? 0.7 : voiceRate;
  const abort = new AbortController();
  const fromServer = usesServerVoice();
  const queue: { text: string; clip?: Promise<{ uri: string; release: () => void } | null> }[] = [];
  let playing: Playing | null = null;
  let closed = false;
  let cancelled = false;
  let audible = false;
  let started = false;
  let wake: () => void = () => undefined;
  const begin = (text: string, rate: number, ms: number | null) => {
    audible = true;
    o.onSentence?.(text, ms ?? estimateMs(text, rate));
    if (started) return;
    started = true;
    o.onStart?.();
  };

  const load = async (text: string) => {
    try {
      const { data, mime } = await api.bytes('POST', '/tts', { text, slow: o.slow ?? false }, abort.signal);
      return await saveSound(data, mime);
    } catch (err) {
      // Without a server voice the device takes over, sentence by sentence.
      if (err instanceof ApiError) return null;
      throw err;
    }
  };

  const loop = (async () => {
    for (;;) {
      if (cancelled) return;
      const next = queue.shift();
      if (!next) {
        if (closed) return;
        await new Promise<void>((r) => (wake = r));
        continue;
      }
      const clip = await next.clip;
      if (cancelled) {
        clip?.release();
        return;
      }
      if (clip) {
        playing = play({ uri: clip.uri }, (ms) => begin(next.text, 1, ms));
        const heard = await playing.done;
        clip.release();
        if (heard || cancelled) continue;
      }
      playing = speakOnDevice(next.text, rate, () => begin(next.text, rate, null));
      await playing.done;
    }
  })().catch(() => undefined);

  return {
    push(text) {
      if (closed || cancelled || !text.trim()) return;
      queue.push({ text, clip: fromServer ? load(text) : undefined });
      wake();
    },
    async finish() {
      closed = true;
      wake();
      await loop;
      return { endedAt: Date.now(), audible };
    },
    cancel() {
      cancelled = true;
      closed = true;
      abort.abort();
      playing?.stop();
      wake();
      for (const q of queue.splice(0)) void q.clip?.then((c) => c?.release());
    },
  };
}

/** One phrase, for "listen" buttons. A new phrase stops the one before it. */
let current: Utterance | null = null;
export async function say(text: string, slow = false): Promise<boolean> {
  current?.cancel();
  const mine = createUtterance({ slow });
  current = mine;
  mine.push(text);
  const { audible } = await mine.finish();
  if (current === mine) current = null;
  return audible;
}
export function hush(): void {
  current?.cancel();
  current = null;
}
