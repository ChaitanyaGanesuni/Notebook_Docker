import type { ActivityKind, FinishDto, SessionMode } from '@speakup/shared';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { isOffline, messageOf } from '@/lib/api';
import { newId } from '@/lib/ids';
import { localStore } from '@/lib/localStore';
import type { PendingRecording } from '@/lib/localStore.types';
import { useMe } from '@/lib/session';
import { deviceSettings } from '@/lib/settings';
import { discardClip } from '@/lib/upload';
import { MicError, useMicrophone, type Recording } from '@/voice/useMicrophone';
import { noteWaiting, submitSolo, type SoloStage } from './solo';

/** The server accepts recordings up to eleven minutes. */
const LONGEST_MS = 660_000;

export type SoloPhase = 'loading' | 'intro' | 'recording' | 'paused' | 'sending' | 'saved' | 'failed';
interface Params {
  mode: Extract<SessionMode, 'THINK' | 'SPEECH'>;
  subjectKey: string;
  prompt: string | null;
  seconds: number;
  lessonDay?: number;
  activity?: ActivityKind;
}

/** One prompt, one answer: the prompt appears, the clock starts, and the time until the first word counts. */
export function useSolo(params: Params, onFinished: (r: FinishDto) => void) {
  const { id: owner } = useMe();
  const [phase, setPhase] = useState<SoloPhase>('intro');
  const [elapsedMs, setElapsed] = useState(0);
  const [begunMs, setBegun] = useState<number | null>(null);
  const [stage, setStage] = useState<SoloStage | null>(null);
  const [error, setError] = useState<{ message: string; micBlocked?: boolean } | null>(null);
  const shownAt = useRef(0);
  const voicedMs = useRef<number | null>(null);
  const kept = useRef<{ item: PendingRecording; recording: Recording } | null>(null);
  const stopRef = useRef<() => void>(() => undefined);

  const mic = useMicrophone((r, ms) => {
    setElapsed(Math.floor(ms / 250) * 250);
    if (r.voiced && voicedMs.current === null) {
      voicedMs.current = ms;
      setBegun(ms);
    }
    if (ms > LONGEST_MS) stopRef.current();
  });

  const start = useCallback(async () => {
    setError(null);
    setElapsed(0);
    setBegun(null);
    voicedMs.current = null;
    try {
      await mic.start({ captions: deviceSettings().captions });
      // The prompt becomes visible now, so this is when thinking time starts.
      shownAt.current = Date.now();
      setPhase('recording');
    } catch (err) {
      setError({ message: messageOf(err), micBlocked: err instanceof MicError && err.code === 'BLOCKED' });
      setPhase('intro');
    }
  }, [mic]);

  const keepForLater = useCallback(async () => {
    const { item, recording } = kept.current!;
    await localStore.addPending(item, recording.clip!);
    noteWaiting();
    setPhase('saved');
  }, []);

  const send = useCallback(async () => {
    const { item, recording } = kept.current!;
    setPhase('sending');
    setError(null);
    try {
      const result = await submitSolo(item, recording.clip, setStage);
      if (recording.clip) discardClip(recording.clip);
      onFinished(result);
    } catch (err) {
      if (isOffline(err) && recording.clip) return keepForLater();
      setError({ message: messageOf(err) });
      setPhase('failed');
    }
  }, [keepForLater, onFinished]);

  const stop = useCallback(async () => {
    setPhase('sending');
    setStage('SENDING');
    try {
      const recording = await mic.stop();
      kept.current = {
        recording,
        item: {
          id: newId(), owner, createdAt: new Date().toISOString(), mode: params.mode, subjectKey: params.subjectKey, prompt: params.prompt ?? '', targetSeconds: params.seconds,
          lessonDay: params.lessonDay, activity: params.activity, gapMs: Math.max(0, recording.startedAt - shownAt.current), mime: recording.clip?.mime ?? '', clientTranscript: recording.transcript,
        },
      };
    } catch (err) {
      setError({ message: messageOf(err) });
      return setPhase('intro');
    }
    await send();
  }, [mic, owner, params.activity, params.lessonDay, params.mode, params.prompt, params.seconds, params.subjectKey, send]);
  useEffect(() => {
    stopRef.current = () => void stop();
  }, [stop]);

  const pause = useCallback(async () => {
    if (await mic.pause()) setPhase('paused');
    else {
      setError({ message: 'Your recording was interrupted and not kept. Start again when you are ready.' });
      setPhase('intro');
    }
  }, [mic]);
  const resume = useCallback(() => {
    mic.resume();
    setPhase('recording');
  }, [mic]);
  const restart = useCallback(async () => {
    if (mic.state !== 'idle') await mic.cancel();
    kept.current = null;
    setError(null);
    setPhase('intro');
  }, [mic]);

  const recording = useRef(false);
  const pauseRef = useRef(pause);
  useEffect(() => {
    recording.current = phase === 'recording';
    pauseRef.current = pause;
  });
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' && recording.current) void pauseRef.current();
    });
    return () => sub.remove();
  }, []);

  return useMemo(() => ({ phase, elapsedMs, begunMs, stage, error, captions: mic.captions, level: mic.level, micState: mic.state, start, stop, pause, resume, restart, send }), [phase, elapsedMs, begunMs, stage, error, mic.captions, mic.level, mic.state, start, stop, pause, resume, restart, send]);
}
