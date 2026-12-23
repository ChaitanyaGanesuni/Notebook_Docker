import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { ReactElement, ReactNode } from 'react';
import { localStore } from '@/lib/localStore';
import { secret } from '@/lib/secret';
import { SessionProvider, useSession } from '@/lib/session';
import { DialogProvider } from '@/ui';
import { ThemeProvider } from '@/ui/theme';
import { ME, PROVIDERS } from './data';
import { device } from './device';
import { server } from './server';

function WhenReady({ children }: { children: ReactNode }) {
  return useSession().state.phase === 'ready' ? children : null;
}

/** Shows a screen the way the app does: signed in through the real session code, with real dialogs and queries. */
export async function show(screen: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0, networkMode: 'always' } } });
  const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 24, bottom: 16, left: 0, right: 0 } };
  return render(
    <SafeAreaProvider initialMetrics={metrics}><QueryClientProvider client={client}><ThemeProvider><SessionProvider><DialogProvider><WhenReady>{screen}</WhenReady></DialogProvider></SessionProvider></ThemeProvider></QueryClientProvider></SafeAreaProvider>,
  );
}

export async function freshPhone({ signedIn = true } = {}) {
  device.reset();
  server.reset();
  await localStore.removePrefix('');
  await localStore.set('server', 'http://home');
  if (signedIn) await secret.set('token', 'token-1');
  else await secret.remove('token');
  server.on('GET', '/status', { json: { version: '1.0.0', authMode: 'personal', needsAccessCode: false } })
    .on('GET', '/me', { json: ME })
    .on('PATCH', '/me', { json: ME })
    .on('POST', '/auth/personal', { json: { token: 'token-2', me: ME } })
    .on('GET', '/providers', { json: PROVIDERS });
}
