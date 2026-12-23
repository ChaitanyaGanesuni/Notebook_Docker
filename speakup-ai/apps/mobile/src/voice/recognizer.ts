import { ExpoSpeechRecognitionModule as Speech } from 'expo-speech-recognition';
import type { Recognizer, RecognizerCallbacks } from './recognizer.types';

/** Android gives the microphone to one app at a time, so captions are only possible when the recogniser can record too (Android 13+). */
export function canCaption(): boolean {
  try {
    return Speech.isRecognitionAvailable() && Speech.supportsRecording();
  } catch {
    return false;
  }
}
export async function captionPermission(): Promise<boolean> {
  return (await Speech.requestPermissionsAsync().catch(() => null))?.granted ?? false;
}

export function startRecognizer(cb: RecognizerCallbacks): Recognizer {
  let finished = '';
  let interim = '';
  let uri: string | null = null;
  let over = false;
  let onOver: () => void = () => undefined;
  const text = () => `${finished} ${interim}`.replace(/\s+/g, ' ').trim();

  const subs = [
    Speech.addListener('result', (e) => {
      const heard = e.results[0]?.transcript ?? '';
      if (e.isFinal) {
        finished = `${finished} ${heard}`;
        interim = '';
      } else interim = heard;
      cb.onCaption(text());
    }),
    // Reported from about -2 (quiet) to 10 (loud).
    Speech.addListener('volumechange', (e) => cb.onLevel(-55 + (e.value + 2) * 3.75)),
    Speech.addListener('audioend', (e) => (uri = e.uri ?? uri)),
    Speech.addListener('error', (e) => {
      // Silence is not a fault; everything else ends the captions.
      if (e.error !== 'no-speech' && e.error !== 'aborted') end(true);
    }),
    Speech.addListener('end', () => end(true)),
  ];
  let stopping = false;
  function end(unexpected: boolean) {
    if (over) return;
    over = true;
    onOver();
    if (unexpected && !stopping) cb.onFailure();
  }
  const cleanUp = () => subs.forEach((s) => s.remove());

  Speech.start({
    lang: 'en-US',
    interimResults: true,
    continuous: true,
    addsPunctuation: true,
    recordingOptions: { persist: true, outputSampleRate: 16000, outputEncoding: 'pcmFormatInt16' },
    volumeChangeEventOptions: { enabled: true, intervalMillis: 80 },
  });

  return {
    records: true,
    async stop() {
      stopping = true;
      if (!over) {
        const done = new Promise<void>((resolve) => (onOver = resolve));
        Speech.stop();
        // The last words and the file arrive just after stopping.
        await Promise.race([done, new Promise((r) => setTimeout(r, 4000))]);
      }
      cleanUp();
      return { uri, transcript: text() };
    },
    abort() {
      stopping = true;
      over = true;
      cleanUp();
      Speech.abort();
    },
  };
}
