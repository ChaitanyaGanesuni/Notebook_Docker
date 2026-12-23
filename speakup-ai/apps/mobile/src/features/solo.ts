import type { ActivityKind, FinishDto, SessionDto } from '@speakup/shared';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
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

export interface SyncState {
  waiting: number;
  syncing: boolean;
  syncNow: () => Promise<void>;
}

let running: Promise<void> | null = null;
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

/** Sends recordings made offline as soon as the server answers again. */
export function useOfflineSync(): SyncState {
  const { id } = useMe();
  const online = useOnline();
  const client = useQueryClient();
  const [waiting, setWaiting] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);

  const syncNow = useCallback(async () => {
    const before = (await localStore.pending(id)).length;
    if (live.current) setWaiting(before);
    if (!before || running) return;
    setSyncing(true);
    running = sendWaiting(id)
      .then(({ sent, left }) => {
        if (live.current) setWaiting(left);
        if (sent) void client.invalidateQueries();
      })
      .finally(() => {
        running = null;
        if (live.current) setSyncing(false);
      });
    await running;
  }, [client, id]);

  useEffect(() => {
    if (online) void syncNow();
  }, [online, syncNow]);
  return { waiting, syncing, syncNow };
}
