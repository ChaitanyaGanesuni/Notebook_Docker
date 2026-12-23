import type { FinishDto } from '@speakup/shared';

/** What the app adjusted after the last session, shown once on its feedback page. */
let last: FinishDto | null = null;
export const rememberFinish = (r: FinishDto) => void (last = r);
export const finishFor = (sessionId: string): FinishDto | null => (last?.session?.id === sessionId ? last : null);
