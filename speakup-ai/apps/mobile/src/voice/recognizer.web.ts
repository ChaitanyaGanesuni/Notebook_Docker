import type { Recognizer, RecognizerCallbacks } from './recognizer.types';

interface BrowserResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface BrowserRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<BrowserResult> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
const constructor = () => {
  const w = window as unknown as Record<string, (new () => BrowserRecognition) | undefined>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

export const canCaption = (): boolean => typeof window !== 'undefined' && !!constructor();
/** The microphone permission covers it in browsers. */
export const captionPermission = async (): Promise<boolean> => true;

/** Browsers can caption and record at the same time, so this only supplies text. */
export function startRecognizer(cb: RecognizerCallbacks): Recognizer {
  const rec = new (constructor()!)();
  let transcript = '';
  let over = false;
  let stopping = false;
  let onOver: () => void = () => undefined;
  rec.lang = 'en-US';
  rec.continuous = true;
  rec.interimResults = true;
  rec.onresult = (e) => {
    transcript = Array.from(e.results, (r) => r[0].transcript).join(' ').replace(/\s+/g, ' ').trim();
    cb.onCaption(transcript);
  };
  const end = () => {
    if (over) return;
    over = true;
    onOver();
    if (!stopping) cb.onFailure();
  };
  rec.onerror = end;
  rec.onend = end;
  rec.start();
  return {
    records: false,
    async stop() {
      stopping = true;
      if (!over) {
        const done = new Promise<void>((resolve) => (onOver = resolve));
        rec.stop();
        await Promise.race([done, new Promise((r) => setTimeout(r, 800))]);
      }
      return { uri: null, transcript };
    },
    abort() {
      stopping = true;
      over = true;
      rec.abort();
    },
  };
}
