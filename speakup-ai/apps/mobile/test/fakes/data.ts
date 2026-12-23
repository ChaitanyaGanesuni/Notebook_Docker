import type { FinishDto, MeDto, MessageDto, ProviderSettingsDto, SessionDto, StreamEvent } from '@speakup/shared';

export const ME = {
  id: 'learner-1', isPersonal: true, email: null,
  profile: { displayName: 'Asha', timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', difficulty: 'INTERMEDIATE', dailyMinutes: 25, storeAudio: false, audioRetentionDays: 7, consentAt: '2026-01-01T00:00:00.000Z', responseLevel: 1 },
} as unknown as MeDto;
export const PROVIDERS = { available: { llm: [{ id: 'groq', label: 'Groq', runsOn: 'THIRD_PARTY' }], stt: [{ id: 'local', label: 'Whisper on this server', runsOn: 'THIS_SERVER' }], tts: [], pronunciation: [] }, selected: {} } as unknown as ProviderSettingsDto;
export const session = (over: Partial<SessionDto> = {}) => ({ id: 's1', status: 'ACTIVE', mode: 'CONVERSATION', subjectKey: 'food', ...over }) as SessionDto;
export const message = (id: string, role: MessageDto['role'], text: string): MessageDto => ({ id, seq: 0, role, text, source: 'VOICE', hasAudio: false, createdAt: '2026-01-01T00:00:00.000Z', metrics: null });
export const line = (id: string, text: string): StreamEvent[] => [{ type: 'delta', text }, { type: 'reply', message: message(id, 'ASSISTANT', text) }];
export const heard = (id: string, text: string): StreamEvent => ({ type: 'transcript', message: message(id, 'USER', text) });
export const finished = (over: Partial<FinishDto> = {}): StreamEvent[] => [{ type: 'stage', stage: 'MEASURING' }, { type: 'finished', result: { discarded: false, session: null, changes: [], lesson: null, ...over } }];
