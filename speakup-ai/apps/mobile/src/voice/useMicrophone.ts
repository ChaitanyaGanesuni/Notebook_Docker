import { AudioQuality, IOSOutputFormat, requestRecordingPermissionsAsync, setAudioModeAsync, useAudioRecorder, type RecordingOptions } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { useSharedValue, withTiming } from 'react-native-reanimated';
import type { AudioClip } from '@/lib/localStore.types';
import { canCaption, captionPermission, startRecognizer } from './recognizer';
import type { Recognizer } from './recognizer.types';
import { voiceLevel } from './level';
import { createVoiceGate, loudness, type GateReading } from './voiceGate';

export type MicState = 'idle' | 'starting' | 'recording' | 'paused' | 'stopping';
export class MicError extends Error {
  constructor(readonly code: 'DENIED' | 'BLOCKED' | 'UNAVAILABLE', message: string) {
    super(message);
  }
}
export interface Recording {
  /** Missing only when the phone's recogniser returned words but no file. */
  clip: AudioClip | null;
  transcript?: string;
  /** Clock time at which the microphone opened. */
  startedAt: number;
}

/** Speech, not music: 16 kHz mono keeps ten minutes under 3 MB. */
const OPTIONS: RecordingOptions = {
  extension: '.m4a',
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 40000,
  isMeteringEnabled: true,
  android: { outputFormat: 'mpeg4', audioEncoder: 'aac', audioSource: 'voice_recognition' },
  ios: { outputFormat: IOSOutputFormat.MPEG4AAC, audioQuality: AudioQuality.HIGH, linearPCMBitDepth: 16, linearPCMIsBigEndian: false, linearPCMIsFloat: false },
  // No bitsPerSecond here: Chromium would keep nine tenths of it for a video track that does not exist. bitRate above is audio only.
  web: { mimeType: 'audio/webm;codecs=opus' },
};
const MIME = Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4';
const POLL_MS = 80;

export async function askForMicrophone(): Promise<void> {
  const p = await requestRecordingPermissionsAsync().catch(() => {
    throw new MicError('UNAVAILABLE', 'No microphone was found. Connect one, or type your answers.');
  });
  if (p.granted) return;
  throw p.canAskAgain
    ? new MicError('DENIED', 'SpeakUp needs the microphone to hear you. Allow it, or type your answers.')
    : new MicError('BLOCKED', Platform.OS === 'web' ? 'The microphone is blocked for this site. Allow it from the icon in the address bar, or type your answers.' : 'The microphone is turned off for SpeakUp. Turn it on in your phone settings, or type your answers.');
}

/** One microphone for the whole app: recording, loudness and, where the device allows it, live captions. */
export function useMicrophone(onReading?: (r: GateReading, elapsedMs: number) => void) {
  const recorder = useAudioRecorder(OPTIONS);
  const [state, setState] = useState<MicState>('idle');
  const [captions, setCaptions] = useState('');
  const level = useSharedValue(0);
  const recognizer = useRef<Recognizer | null>(null);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef(0);
  const run = useRef(0);
  const wanted = useRef(false);
  const reading = useRef(onReading);
  useEffect(() => {
    reading.current = onReading;
  });

  const stopPolling = useCallback(() => {
    if (poll.current) clearInterval(poll.current);
    poll.current = null;
    voiceLevel.now = 0;
    level.set(withTiming(0, { duration: 200 }));
  }, [level]);

  const listen = useCallback(
    (db: number, gate: ReturnType<typeof createVoiceGate>) => {
      const now = Date.now();
      voiceLevel.now = loudness(db);
      level.set(withTiming(voiceLevel.now, { duration: POLL_MS }));
      reading.current?.(gate(db, now), now - startedAt.current);
    },
    [level],
  );

  const startRecorder = useCallback(async () => {
    await recorder.prepareToRecordAsync();
    recorder.record();
    startedAt.current = Date.now();
    const gate = createVoiceGate();
    if (poll.current) clearInterval(poll.current);
    poll.current = setInterval(() => {
      const s = recorder.getStatus();
      if (s.isRecording && s.metering !== undefined) listen(s.metering, gate);
    }, POLL_MS);
  }, [recorder, listen]);

  const start = useCallback(
    async (o: { captions: boolean }) => {
      const mine = ++run.current;
      wanted.current = true;
      setCaptions('');
      setState('starting');
      try {
        await askForMicrophone();
        if (mine !== run.current) return;
        await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
        if (mine !== run.current) {
          // Cancelled meanwhile: hand the audio back unless a newer recording needs it.
          if (!wanted.current) await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true });
          return;
        }
        const wantsCaptions = o.captions && canCaption() && (await captionPermission());
        const callbacks = (onFailure: () => void) => ({ onCaption: (t: string) => mine === run.current && setCaptions(t), onLevel: () => undefined as void, onFailure });

        if (wantsCaptions && Platform.OS !== 'web') {
          const gate = createVoiceGate();
          startedAt.current = Date.now();
          try {
            recognizer.current = startRecognizer({
              ...callbacks(() => {
                // The phone's service gave up. Carry on with a plain recording so the learner can keep talking.
                recognizer.current?.abort();
                recognizer.current = null;
                if (mine === run.current) void startRecorder().catch(() => setState('idle'));
              }),
              onLevel: (db) => listen(db, gate),
            });
          } catch {
            recognizer.current = null;
          }
        }
        if (!recognizer.current) {
          await startRecorder();
          if (wantsCaptions && Platform.OS === 'web') {
            try {
              recognizer.current = startRecognizer(callbacks(() => (recognizer.current = null)));
            } catch {
              recognizer.current = null;
            }
          }
        }
        if (mine !== run.current) {
          // Cancelled while the microphone was still opening.
          if (!wanted.current) stopPolling();
          if (!recognizer.current?.records) await recorder.stop().catch(() => undefined);
          return;
        }
        setState('recording');
      } catch (err) {
        if (mine === run.current) setState('idle');
        throw err instanceof MicError ? err : new MicError('UNAVAILABLE', 'The microphone could not be started. Another app may be using it.');
      }
    },
    [listen, recorder, startRecorder, stopPolling],
  );

  const release = useCallback(async () => {
    wanted.current = false;
    stopPolling();
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
  }, [stopPolling]);

  const stop = useCallback(async (): Promise<Recording> => {
    ++run.current;
    setState('stopping');
    const began = startedAt.current;
    const rec = recognizer.current;
    recognizer.current = null;
    try {
      if (rec?.records) {
        const { uri, transcript } = await rec.stop();
        return { clip: uri ? { uri, mime: 'audio/wav', durationMs: Date.now() - began } : null, transcript: transcript || undefined, startedAt: began };
      }
      const durationMs = recorder.getStatus().durationMillis;
      const [, heard] = await Promise.all([recorder.stop(), rec?.stop()]);
      if (!recorder.uri) throw new MicError('UNAVAILABLE', 'The recording could not be saved. Try once more.');
      return { clip: { uri: recorder.uri, mime: MIME, durationMs }, transcript: heard?.transcript || undefined, startedAt: began };
    } finally {
      await release();
      setState('idle');
    }
  }, [recorder, release]);

  const cancel = useCallback(async () => {
    ++run.current;
    const rec = recognizer.current;
    recognizer.current = null;
    rec?.abort();
    if (!rec?.records) await recorder.stop().catch(() => undefined);
    setCaptions('');
    await release();
    setState('idle');
  }, [recorder, release]);

  /** Returns false when this recording cannot be paused and was dropped instead. */
  const pause = useCallback(async (): Promise<boolean> => {
    if (recognizer.current?.records) {
      await cancel();
      return false;
    }
    recognizer.current?.abort();
    recognizer.current = null;
    recorder.pause();
    setState('paused');
    return true;
  }, [cancel, recorder]);
  const resume = useCallback(() => {
    recorder.record();
    setState('recording');
  }, [recorder]);

  useEffect(
    () => () => {
      ++run.current;
      recognizer.current?.abort();
      recognizer.current = null;
      if (poll.current) clearInterval(poll.current);
      if (wanted.current) void setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => undefined);
      wanted.current = false;
      // Leaving the screen must always close the microphone, in browsers too.
      try {
        if (recorder.getStatus().isRecording) void recorder.stop().catch(() => undefined);
      } catch {
        // Already released with the screen.
      }
    },
    [recorder],
  );

  return useMemo(() => ({ state, captions, level, start, stop, pause, resume, cancel }), [state, captions, level, start, stop, pause, resume, cancel]);
}
export type Microphone = ReturnType<typeof useMicrophone>;
