import type { AuthDto, MeDto, ProfileDto, StatusDto } from '@speakup/shared';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError, isOffline } from './api';
import { cached, clearCache } from './cache';
import { localStore } from './localStore';
import { secret } from './secret';
import { defaultServerUrl } from './serverUrl';

type SessionState =
  | { phase: 'loading' }
  /** No server found yet, or the one we knew stopped answering before anyone signed in. */
  | { phase: 'connect'; problem?: string }
  | { phase: 'signIn'; status: StatusDto }
  | { phase: 'ready'; me: MeDto };

export type SignIn = { accessCode?: string } | { email: string; password: string; displayName?: string };

interface SessionValue {
  state: SessionState;
  serverUrl: string;
  connect(url: string): Promise<void>;
  signIn(input: SignIn): Promise<void>;
  signOut(): Promise<void>;
  /** Shows the address form again. */
  changeServer(): void;
  updateProfile(patch: Partial<Omit<ProfileDto, 'consentAt' | 'responseLevel'>> & { consent?: true }): Promise<void>;
  deleteAccount(): Promise<void>;
}

const Context = createContext<SessionValue | null>(null);
export const useSession = (): SessionValue => use(Context)!;
export const useMe = (): MeDto => {
  const { state } = useSession();
  if (state.phase !== 'ready') throw new Error('useMe needs a signed-in learner');
  return state.me;
};

const localTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ phase: 'loading' });
  const [serverUrl, setServerUrl] = useState('');
  const queries = useQueryClient();

  const accept = useCallback(async ({ token, me }: AuthDto) => {
    api.token = token;
    await secret.set('token', token);
    // Days, streaks and "today" follow the learner's own clock.
    const timezone = localTimezone();
    const current = me.profile.timezone === timezone ? me : await api.json<MeDto>('PATCH', '/me', { timezone }).catch(() => me);
    setState({ phase: 'ready', me: current });
  }, []);

  const connect = useCallback(
    async (url: string) => {
      api.baseUrl = url;
      const status = await api.get<StatusDto>('/status');
      if (typeof status?.authMode !== 'string') throw new ApiError('BAD_REQUEST', 'That address answered, but it is not a SpeakUp server.');
      setServerUrl(url);
      await localStore.set('server', url);
      // Nothing to type in personal mode without a code, so do not ask.
      if (status.authMode === 'personal' && !status.needsAccessCode) await accept(await api.json<AuthDto>('POST', '/auth/personal', {}));
      else setState({ phase: 'signIn', status });
    },
    [accept],
  );

  const forget = useCallback(async () => {
    api.token = null;
    await secret.remove('token');
    await clearCache();
    queries.clear();
  }, [queries]);

  /** Signing out on purpose must not sign straight back in, which a server without a code would do. */
  const signOut = useCallback(async () => {
    await forget();
    const status = await api.get<StatusDto>('/status').catch(() => null);
    const nothingToType = status?.authMode === 'personal' && !status.needsAccessCode;
    setState(status && !nothingToType ? { phase: 'signIn', status } : { phase: 'connect' });
  }, [forget]);

  /** After an expired sign-in or a deleted account: back in where nothing needs typing, otherwise the sign-in form. */
  const startOver = useCallback(async () => {
    await forget();
    await connect(api.baseUrl).catch((err: unknown) => setState({ phase: 'connect', problem: isOffline(err) ? undefined : (err as Error).message }));
  }, [forget, connect]);

  useEffect(() => {
    api.onSignedOut = () => void startOver();
  }, [startOver]);

  useEffect(() => {
    let live = true;
    void (async () => {
      const url = (await localStore.get('server').catch(() => null)) || defaultServerUrl();
      const token = await secret.get('token').catch(() => null);
      if (!url) return void (live && setState({ phase: 'connect' }));
      api.baseUrl = url;
      setServerUrl(url);
      try {
        if (token) {
          api.token = token;
          // Works offline too: the last known profile is kept on the device.
          const me = await cached('me', () => api.get<MeDto>('/me'));
          if (live) setState({ phase: 'ready', me });
        } else await connect(url);
      } catch (err) {
        if (!live) return;
        if (err instanceof ApiError && err.status === 401) return;
        setState({ phase: 'connect', problem: isOffline(err) ? undefined : (err as Error).message });
      }
    })();
    return () => void (live = false);
  }, [connect]);

  const value = useMemo<SessionValue>(
    () => ({
      state,
      serverUrl,
      connect,
      async signIn(input) {
        const path = 'email' in input ? (input.displayName ? '/auth/register' : '/auth/login') : '/auth/personal';
        await accept(await api.json<AuthDto>('POST', path, input));
      },
      signOut,
      changeServer: () => setState({ phase: 'connect' }),
      async updateProfile(patch) {
        const me = await api.json<MeDto>('PATCH', '/me', patch);
        await localStore.set('cache:me', JSON.stringify(me));
        setState({ phase: 'ready', me });
      },
      async deleteAccount() {
        await api.json('DELETE', '/me');
        await startOver();
      },
    }),
    [state, serverUrl, connect, accept, signOut, startOver],
  );
  return <Context value={value}>{children}</Context>;
}
