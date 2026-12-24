import type { ActivityKind, FinishDto, MessageDto, SessionDto, SessionMode, StreamEvent } from '@speakup/shared';
import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import { api, ApiError, messageOf } from '@/lib/api';
import { newId } from '@/lib/ids';
import { deviceSettings } from '@/lib/settings';
import { discardClip } from '@/lib/upload';
import { createSentenceBuffer } from '@/voice/sentences';
import { createUtterance, type Utterance } from '@/voice/speaker';
import { MicError, useMicrophone, type Recording } from '@/voice/useMicrophone';
import { finishSession, type FinishStage } from './finish';

export interface ConversationParams {
  mode: SessionMode;
  subjectKey: string;
  /** The question they picked, for the partner to open with. */
  prompt?: string;
  lessonDay?: number;
  activity?: ActivityKind;
}

export type Phase = 'opening' | 'speaking' | 'ready' | 'listening' | 'sending' | 'thinking' | 'paused' | 'ending' | 'failed';
/** What pressing "try again" repeats. */
type Retry = 'open' | 'turn' | 'reply' | 'finish';

interface State {
  phase: Phase;
  messages: MessageDto[];
  /** The partner's reply while it is still being written. */
  draft: string;
  error: { message: string; retry: Retry | null; micBlocked?: boolean } | null;
  notice: string | null;
  stage: FinishStage | null;
  silent: boolean;
  /** How far the partner's voice has come in the current line, in words. Null when all of it was heard. */
  voiced: Voiced | null;
}
export interface Voiced {
  before: number;
  words: string[];
  ms: number;
}
type Action =
  | { type: 'phase'; phase: Phase }
  | { type: 'heard'; message: MessageDto }
  | { type: 'delta'; text: string }
  | { type: 'replied'; message: MessageDto }
  | { type: 'failed'; message: string; retry: Retry | null; micBlocked?: boolean }
  | { type: 'notice'; text: string | null }
  | { type: 'stage'; stage: FinishStage }
  | { type: 'silent' }
  | { type: 'voice'; sentence: string; ms: number }
  | { type: 'voiceOver' };

const START: State = { phase: 'opening', messages: [], draft: '', error: null, notice: null, stage: null, silent: false, voiced: null };
const wordsOf = (t: string) => t.split(/\s+/).filter(Boolean);
const NOT_YET: Voiced = { before: 0, words: [], ms: 0 };
const add = (list: MessageDto[], m: MessageDto) => (list.some((x) => x.id === m.id) ? list : [...list, m]);

export function conversationReducer(s: State, a: Action): State {
  switch (a.type) {
    case 'phase': return { ...s, phase: a.phase, error: null, ...(a.phase === 'listening' || a.phase === 'ready' || a.phase === 'paused' ? { voiced: null } : {}), ...(a.phase === 'listening' || a.phase === 'sending' ? { notice: null } : {}) };
    case 'heard': return { ...s, messages: add(s.messages, a.message), phase: 'thinking', draft: '' };
    case 'delta': return { ...s, draft: s.draft + a.text, voiced: s.draft ? s.voiced : NOT_YET };
    case 'voice': return { ...s, voiced: { before: s.voiced ? s.voiced.before + s.voiced.words.length : 0, words: wordsOf(a.sentence), ms: a.ms } };
    case 'voiceOver': return { ...s, voiced: null };
    case 'replied': return { ...s, messages: add(s.messages, a.message), draft: '' };
    case 'failed': return { ...s, voiced: null, phase: a.retry ? 'failed' : 'ready', draft: '', error: { message: a.message, retry: a.retry, micBlocked: a.micBlocked } };
    case 'notice': return { ...s, notice: a.text };
    case 'stage': return { ...s, stage: a.stage };
    case 'silent': return { ...s, silent: true, voiced: null };
  }
}

interface PendingTurn {
  fields: Record<string, string | number | undefined>;
  recording: Recording | null;
}

/** Runs one spoken conversation: the partner speaks, the microphone opens, the answer goes to the server, and so on until the learner ends it. */
export function useConversation(params: ConversationParams, onFinished: (r: FinishDto) => void) {
  const [state, dispatch] = useReducer(conversationReducer, START);
  const session = useRef<SessionDto | null>(null);
  const clientId = useRef(newId());
  const abort = useRef(new AbortController());
  const voice = useRef<Utterance | null>(null);
  const partnerEndedAt = useRef<number | null>(null);
  const pending = useRef<PendingTurn | null>(null);
  const phase = useRef<Phase>('opening');
  const pausedFrom = useRef<Phase | null>(null);
  const finished = useRef(onFinished);
  useEffect(() => {
    phase.current = state.phase;
    finished.current = onFinished;
  });

  const go = useCallback((p: Phase) => {
    phase.current = p;
    dispatch({ type: 'phase', phase: p });
  }, []);
  const fail = useCallback((err: unknown, retry: Retry | null) => {
    if (err instanceof ApiError && err.code === 'ABORTED') return;
    phase.current = retry ? 'failed' : 'ready';
    dispatch({ type: 'failed', message: messageOf(err), retry, micBlocked: err instanceof MicError && err.code === 'BLOCKED' });
  }, []);

  const doneRef = useRef<() => void>(() => undefined);
  const mic = useMicrophone((r) => {
    const limit = deviceSettings().silenceSeconds;
    if (limit && phase.current === 'listening' && r.silentMs > limit * 1000) doneRef.current();
  });

  const listen = useCallback(async () => {
    if (voice.current) {
      // They cut in: the answer starts from here, not from the end of a line nobody heard.
      voice.current.cancel();
      voice.current = null;
      partnerEndedAt.current = Date.now();
    }
    go('listening');
    try {
      await mic.start({ captions: deviceSettings().captions });
    } catch (err) {
      fail(err, null);
    }
  }, [fail, go, mic]);

  /** Reads events from the server and speaks the reply while it is still arriving. */
  const follow = useCallback(
    async (events: AsyncGenerator<StreamEvent>, retry: Retry) => {
      const sentences = createSentenceBuffer();
      const speaker = createUtterance({ onStart: () => phase.current === 'thinking' || phase.current === 'opening' ? go('speaking') : undefined, onSentence: (sentence, ms) => dispatch({ type: 'voice', sentence, ms }) });
      voice.current = speaker;
      let replied = false;
      try {
        for await (const e of events) {
          if (e.type === 'transcript') {
            pending.current = null;
            retry = 'reply';
            dispatch({ type: 'heard', message: e.message });
            phase.current = 'thinking';
          } else if (e.type === 'delta') {
            dispatch({ type: 'delta', text: e.text });
            sentences.push(e.text).forEach((s) => speaker.push(s));
          } else if (e.type === 'reply') {
            replied = true;
            dispatch({ type: 'replied', message: e.message });
          }
        }
      } catch (err) {
        speaker.cancel();
        if (err instanceof ApiError && err.code === 'NO_SPEECH') {
          pending.current = null;
          return fail(err, null);
        }
        return fail(err, retry);
      }
      if (!replied) return fail(new Error('No reply arrived. Try again.'), retry);
      sentences.flush().forEach((s) => speaker.push(s));
      const { endedAt, audible } = await speaker.finish();
      if (voice.current !== speaker) return;
      voice.current = null;
      dispatch({ type: 'voiceOver' });
      partnerEndedAt.current = audible ? endedAt : null;
      if (!audible) dispatch({ type: 'silent' });
      if (phase.current !== 'speaking' && phase.current !== 'thinking' && phase.current !== 'opening') return;
      // Without a voice they still have to read the line, so the microphone waits for a tap.
      if (deviceSettings().autoListen && audible) await listen();
      else go('ready');
    },
    [fail, go, listen],
  );

  const reply = useCallback(async () => {
    go(session.current && state.messages.length ? 'thinking' : 'opening');
    await follow(api.stream(`/sessions/${session.current!.id}/reply`, {}, abort.current.signal), 'reply');
  }, [follow, go, state.messages.length]);

  const { mode, subjectKey, prompt, lessonDay, activity } = params;
  const open = useCallback(async () => {
    go('opening');
    try {
      session.current = await api.json<SessionDto>('POST', '/sessions', { mode, subjectKey, prompt, lessonDay, activity, clientId: clientId.current });
    } catch (err) {
      return fail(err, 'open');
    }
    if (abort.current.signal.aborted) return;
    await follow(api.stream(`/sessions/${session.current.id}/reply`, {}, abort.current.signal), 'reply');
  }, [activity, fail, follow, go, lessonDay, mode, prompt, subjectKey]);

  const send = useCallback(async () => {
    const turn = pending.current!;
    go('sending');
    await follow(api.stream(`/sessions/${session.current!.id}/turns`, { fields: turn.fields, clip: turn.recording?.clip ?? undefined }, abort.current.signal), 'turn');
    // Kept while a retry might need it, then removed from the device.
    if (!pending.current && turn.recording?.clip) discardClip(turn.recording.clip);
  }, [follow, go]);

  const done = useCallback(async () => {
    if (phase.current !== 'listening') return;
    go('sending');
    try {
      const recording = await mic.stop();
      const gap = partnerEndedAt.current === null ? undefined : Math.max(0, recording.startedAt - partnerEndedAt.current);
      // A long wait before the microphone opened says nothing about hesitation.
      pending.current = { recording, fields: { clientId: newId(), clientTranscript: recording.transcript, gapMs: gap !== undefined && gap < 30_000 ? gap : undefined } };
    } catch (err) {
      return fail(err, null);
    }
    await send();
  }, [fail, go, mic, send]);
  useEffect(() => {
    doneRef.current = () => void done();
  }, [done]);

  const type = useCallback(
    async (text: string) => {
      if (!text.trim() || !session.current) return;
      voice.current?.cancel();
      voice.current = null;
      if (mic.state !== 'idle') await mic.cancel();
      pending.current = { recording: null, fields: { clientId: newId(), text: text.trim() } };
      await send();
    },
    [mic, send],
  );

  const pause = useCallback(async () => {
    pausedFrom.current = phase.current;
    if (phase.current === 'speaking') {
      voice.current?.cancel();
      voice.current = null;
    }
    go('paused');
    if (mic.state === 'recording' && !(await mic.pause())) {
      pausedFrom.current = 'ready';
      dispatch({ type: 'notice', text: 'Your unfinished answer was not kept. Start it again when you are ready.' });
    } else if (mic.state === 'starting') {
      await mic.cancel();
      pausedFrom.current = 'ready';
    }
  }, [go, mic]);
  const resume = useCallback(() => {
    if (pausedFrom.current === 'listening' && mic.state === 'paused') {
      go('listening');
      mic.resume();
    } else go('ready');
  }, [go, mic]);

  const end = useCallback(async () => {
    voice.current?.cancel();
    voice.current = null;
    if (mic.state !== 'idle') await mic.cancel();
    if (!session.current) return finished.current({ discarded: true, session: null, changes: [], lesson: null });
    go('ending');
    try {
      finished.current(await finishSession(session.current.id, { onStage: (stage) => dispatch({ type: 'stage', stage }), signal: abort.current.signal }));
    } catch (err) {
      fail(err, 'finish');
    }
  }, [fail, go, mic]);

  /** Leaves without feedback and removes the session from the server. */
  const abandon = useCallback(async () => {
    abort.current.abort();
    voice.current?.cancel();
    if (mic.state !== 'idle') await mic.cancel();
    if (session.current) await api.json('DELETE', `/sessions/${session.current.id}`).catch(() => undefined);
  }, [mic]);

  const retry = useCallback(async () => {
    const what = state.error?.retry;
    if (what === 'open') await open();
    else if (what === 'turn' && pending.current) await send();
    else if (what === 'finish') await end();
    else if (what) await reply();
  }, [end, open, reply, send, state.error]);

  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void open();
  }, [open]);
  useEffect(() => {
    // React may mount twice while developing; a used controller must not cancel the second life.
    if (abort.current.signal.aborted) abort.current = new AbortController();
    const controller = abort.current;
    return () => {
      controller.abort();
      voice.current?.cancel();
    };
  }, []);

  // Nothing is heard or recorded while the app is in the background.
  const pauseRef = useRef(pause);
  useEffect(() => {
    pauseRef.current = pause;
  }, [pause]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' && (phase.current === 'listening' || phase.current === 'speaking')) void pauseRef.current();
    });
    return () => sub.remove();
  }, []);

  return useMemo(
    () => ({ ...state, captions: mic.captions, level: mic.level, micState: mic.state, hasSpoken: state.messages.some((m) => m.role === 'USER'), listen, done, type, pause, resume, end, abandon, retry }),
    [state, mic.captions, mic.level, mic.state, listen, done, type, pause, resume, end, abandon, retry],
  );
}
