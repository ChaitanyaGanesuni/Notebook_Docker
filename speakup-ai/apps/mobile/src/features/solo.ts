import type { ActivityKind, FinishDto, SessionDto } from '@speakup/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { api, ApiError, isOffline } from '@/lib/api';
import { localStore } from '@/lib/localStore';
import type { AudioClip, PendingRecording } from '@/lib/localStore.types';
import { useOnline } from '@/lib/queries';
import { useMe } from '@/lib/session';
import { finishSession, type FinishStage } from './finish';

export type SoloStage = 'SENDING' | FinishStage;
/** Sent again safely: the same id always means the same session and the same turn. */
export async function submitSolo(item: PendingRecording, clip: AudioClip | null, onStage?: (s: SoloStage) => void): Promise<FinishDto> {
  onStage?.('SENDING');
  const session = await api.json<SessionDto>('POST', '/sessions', {
    mode: item.mode, subjectKey: item.subjectKey, prompt: item.prompt, targetSeconds: item.targetSeconds, clientId: item.id, lessonDay: item.lessonDay, activity: item.activity as ActivityKind | undefined,
  });
  if (session.status === 'ACTIVE') {
    try {
      for await (const _ of api.stream(`/sessions/${session.id}/turns`, { fields: { clientId: `${item.id}-1`, gapMs: item.gapMs, clientTranscript: item.clientTranscript }, clip: clip ?? undefined })) void _;
    } catch (err) {
      // Nothing usable in it: close the empty session rather than leaving it open for ever.
      if (err instanceof ApiError && (err.code === 'NO_SPEECH' || err.code === 'AUDIO_UNREADABLE')) await finishSession(session.id).catch(() => undefined);
      throw err;
    }
  }
  return finishSession(session.id, { endedAt: item.createdAt, onStage });
}

/** Errors after which sending the same recording again cannot succeed. */
const HOPELESS = new Set(['NO_SPEECH', 'AUDIO_UNREADABLE', 'BAD_REQUEST', 'NOT_FOUND', 'TOO_LARGE']);

let running: Promise<number> | null = null;
export async function sendWaiting(owner: string): Promise<{ sent: number; left: number }> {
  let sent = 0;
  for (const item of await localStore.pending(owner)) {
    try {
      const clip = await localStore.pendingClip(item);
      if (clip || item.clientTranscript) {
        await submitSolo(item, clip);
        sent++;
      }
      await localStore.removePending(item.id);
    } catch (err) {
      if (err instanceof ApiError && HOPELESS.has(err.code)) await localStore.removePending(item.id);
      else if (isOffline(err)) break;
    }
  }
  return { sent, left: (await localStore.pending(owner)).length };
}

interface SyncState {
  waiting: number;
  syncing: boolean;
}
let sync: SyncState = { waiting: 0, syncing: false };
const watchers = new Set<() => void>();
const setSync = (patch: Partial<SyncState>) => {
  sync = { ...sync, ...patch };
  watchers.forEach((fn) => fn());
};
const watch = (fn: () => void) => {
  watchers.add(fn);
  return () => void watchers.delete(fn);
};
const current = () => sync;
/** How many recordings are still waiting on this device. */
export const useSyncState = () => useSyncExternalStore(watch, current, current);

/** One more recording was just kept for later. */
export const noteWaiting = () => setSync({ waiting: sync.waiting + 1 });

export function syncNow(owner: string): Promise<number> {
  running ??= (async () => {
    setSync({ waiting: (await localStore.pending(owner)).length });
    if (!sync.waiting) return 0;
    setSync({ syncing: true });
    const { sent, left } = await sendWaiting(owner);
    setSync({ waiting: left });
    return sent;
  })().finally(() => {
    running = null;
    setSync({ syncing: false });
  });
  return running;
}

/** While the server cannot be reached, look for it this often. */
const LOOK_EVERY_MS = 10_000;

/** Keeps looking for a lost server, and sends recordings made meanwhile as soon as it answers. Mounted once. */
export function OfflineSync(): null {
  const { id } = useMe();
  const online = useOnline();
  const client = useQueryClient();
  useEffect(() => {
    if (online) {
      void syncNow(id).then((sent) => (sent ? client.invalidateQueries() : undefined));
      return;
    }
    const look = () => void api.get('/status').catch(() => undefined);
    const timer = setInterval(look, LOOK_EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && look());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [client, id, online]);
  return null;
}
