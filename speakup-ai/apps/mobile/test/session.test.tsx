import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { api } from '@/lib/api';
import { localStore } from '@/lib/localStore';
import { secret } from '@/lib/secret';
import { SessionProvider, useSession } from '@/lib/session';
import { freshPhone } from './fakes/app';
import { ME } from './fakes/data';
import { problem, server } from './fakes/server';

const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={new QueryClient()}><SessionProvider>{children}</SessionProvider></QueryClientProvider>;
const open = async (phase: string) => {
  const { result } = await renderHook(() => useSession(), { wrapper });
  await waitFor(() => expect(result.current.state.phase).toBe(phase));
  return result;
};
const CODE = { json: { version: '1.0.0', authMode: 'personal', needsAccessCode: true } };

it('needs nothing typed on a personal server without a code', async () => {
  await freshPhone({ signedIn: false });
  await open('ready');
  expect(await secret.get('token')).toBe('token-2');
});

it('asks for the code when the server has one, and says when it is wrong', async () => {
  await freshPhone({ signedIn: false });
  server.on('GET', '/status', CODE).on('POST', '/auth/personal', problem(401, 'UNAUTHORIZED', 'That access code is not right.'), { json: { token: 'token-3', me: ME } });
  const s = await open('signIn');
  await act(async () => void (await expect(s.current.signIn({ accessCode: 'wrong' })).rejects.toThrow('not right')));
  expect(s.current.state.phase).toBe('signIn');
  await act(() => s.current.signIn({ accessCode: 'right' }));
  expect(s.current.state.phase).toBe('ready');
});

it('opens without a connection using what the device remembers', async () => {
  await freshPhone();
  await localStore.set('cache:me', JSON.stringify(ME));
  server.offline = true;
  const s = await open('ready');
  expect(s.current.state).toMatchObject({ me: { profile: { displayName: 'Asha' } } });
});

it('starts again after deleting the account, with nothing left on the device', async () => {
  await freshPhone();
  server.on('DELETE', '/me', {});
  const s = await open('ready');
  await localStore.set('cache:dashboard:7', 'private');
  await act(() => s.current.deleteAccount());
  expect(s.current.state.phase).toBe('ready');
  expect(server.calls('POST', /auth\/personal/)).toHaveLength(1);
  expect(await localStore.get('cache:dashboard:7')).toBeNull();
});

it('stays signed out after signing out on purpose', async () => {
  await freshPhone();
  const s = await open('ready');
  await act(() => s.current.signOut());
  expect(s.current.state.phase).toBe('connect');
  expect(await secret.get('token')).toBeNull();
});

it('renews an expired sign-in, and ignores late refusals of the old one', async () => {
  await freshPhone();
  const s = await open('ready');
  server.on('GET', '/plan', (r) => (r.token === 'token-1' ? problem(401, 'UNAUTHORIZED') : { json: {} }));
  await act(async () => void (await Promise.allSettled([api.get('/plan'), api.get('/plan')])));
  await waitFor(() => expect(api.token).toBe('token-2'));
  expect(s.current.state.phase).toBe('ready');
  expect(server.calls('POST', /auth\/personal/)).toHaveLength(1);
});
