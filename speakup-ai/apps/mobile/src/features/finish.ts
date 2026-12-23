import type { FinishDto } from '@speakup/shared';
import { api, isOffline } from '@/lib/api';

export type FinishStage = 'MEASURING' | 'EVALUATING' | 'SAVING';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The server keeps working if the connection drops, so asking again picks up the same evaluation. */
export async function finishSession(id: string, o: { endedAt?: string; onStage?: (s: FinishStage) => void; signal?: AbortSignal } = {}): Promise<FinishDto> {
  for (let attempt = 0; ; attempt++) {
    try {
      for await (const e of api.stream(`/sessions/${id}/finish`, { json: o.endedAt ? { endedAt: o.endedAt } : {} }, o.signal)) {
        if (e.type === 'stage') o.onStage?.(e.stage);
        if (e.type === 'finished') return e.result;
      }
      throw new Error('The feedback did not arrive. Try again.');
    } catch (err) {
      if (!isOffline(err) || attempt >= 2) throw err;
      await wait(1500 * (attempt + 1));
    }
  }
}
