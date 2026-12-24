import type { DashboardDto, LessonDto, PlanDto, ProviderSettingsDto, SessionDetailDto, SessionDto, SessionMode, VocabularyDto } from '@speakup/shared';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useSyncExternalStore } from 'react';
import { api } from './api';
import { cached } from './cache';

export const useOnline = () => useSyncExternalStore(api.subscribe, api.isReachable, api.isReachable);

export const useDashboard = (days: 7 | 15 | 30 = 7) => useQuery({ queryKey: ['dashboard', days], queryFn: () => cached(`dashboard:${days}`, () => api.get<DashboardDto>(`/dashboard?days=${days}`)) });
export const usePlan = () => useQuery({ queryKey: ['plan'], queryFn: () => cached('plan', () => api.get<PlanDto>('/plan')) });
export const useLesson = (day: number | 'today' | null) => useQuery({ enabled: day !== null, queryKey: ['lesson', day], queryFn: () => cached(`lesson:${day}`, () => api.get<LessonDto>(day === 'today' ? '/plan/today' : `/plan/days/${day}`)) });
export const useProviders = () => useQuery({ queryKey: ['providers'], queryFn: () => cached('providers', () => api.get<ProviderSettingsDto>('/providers')), staleTime: 60_000 });
export const useVocabulary = () => useQuery({ queryKey: ['vocabulary'], queryFn: () => cached('vocabulary', () => api.get<VocabularyDto[]>('/vocabulary')) });
export const usePronunciationFocus = () => useQuery({ queryKey: ['focus'], queryFn: () => cached('focus', () => api.get<{ words: string[]; assessor: string | null }>('/pronunciation/focus')) });
/** Transcripts are private, so they are never kept in the device cache. */
export const useSessionDetail = (id: string) => useQuery({ queryKey: ['session', id], queryFn: () => api.get<SessionDetailDto>(`/sessions/${id}`) });
export const useHistory = (mode?: SessionMode) =>
  useInfiniteQuery({
    queryKey: ['history', mode ?? 'all'],
    initialPageParam: '',
    queryFn: ({ pageParam }) => api.get<{ items: SessionDto[]; nextCursor: string | null }>(`/sessions?take=20${mode ? `&mode=${mode}` : ''}${pageParam ? `&cursor=${pageParam}` : ''}`),
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });

/** After practice almost every number in the app can change. */
export function useRefreshAll() {
  const client = useQueryClient();
  return useCallback(() => client.invalidateQueries(), [client]);
}
