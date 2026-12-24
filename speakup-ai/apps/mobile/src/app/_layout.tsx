import { Gabarito_600SemiBold } from '@expo-google-fonts/gabarito/600SemiBold';
import { Gabarito_700Bold } from '@expo-google-fonts/gabarito/700Bold';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect, useState } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { OfflineSync } from '@/features/solo';
import { isOffline } from '@/lib/api';
import { useProviders } from '@/lib/queries';
import { SessionProvider, useSession } from '@/lib/session';
import { loadSettings } from '@/lib/settings';
import { DialogProvider } from '@/ui';
import { ThemeProvider, useColors } from '@/ui/theme';
import { setServerVoice } from '@/voice/speaker';

void SplashScreen.preventAutoHideAsync();
const queries = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: (n, err) => n < 1 && isOffline(err), networkMode: 'always' } } });

export default function RootLayout() {
  const [fonts, fontError] = useFonts({ Gabarito_600SemiBold, Gabarito_700Bold, InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold });
  const [settings, setSettings] = useState(false);
  useEffect(() => void loadSettings().finally(() => setSettings(true)), []);
  // Missing fonts must not keep anyone out; the system font takes over.
  if (!(fonts || fontError) || !settings) return null;
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queries}>
        <ThemeProvider>
          <SessionProvider>
            <DialogProvider>
              <Navigation />
            </DialogProvider>
          </SessionProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

function Navigation() {
  const c = useColors();
  const { state } = useSession();
  const loading = state.phase === 'loading';
  useEffect(() => {
    if (!loading) SplashScreen.hide();
  }, [loading]);
  useEffect(() => void SystemUI.setBackgroundColorAsync(c.bg), [c.bg]);
  if (loading) return null;
  const signedIn = state.phase === 'ready';
  const agreed = signedIn && !!state.me.profile.consentAt;
  return (
    <>
      <StatusBar style={c.scheme === 'dark' ? 'light' : 'dark'} />
      {agreed ? <VoiceSetup /> : null}
      {agreed ? <OfflineSync /> : null}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'slide_from_right' }}>
        <Stack.Protected guard={agreed}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="choose/[mode]" />
          <Stack.Screen name="talk" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="solo" options={{ gestureEnabled: false, animation: 'fade' }} />
          <Stack.Screen name="session/[id]" options={{ animation: 'fade' }} />
          <Stack.Screen name="lesson/[day]" />
          <Stack.Screen name="pronounce/index" />
          <Stack.Screen name="pronounce/[key]" />
          <Stack.Screen name="history" />
          <Stack.Screen name="words" />
          <Stack.Screen name="settings" />
          <Stack.Screen name="privacy" />
          <Stack.Screen name="providers" />
        </Stack.Protected>
        <Stack.Protected guard={signedIn && !agreed}>
          <Stack.Screen name="start" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

function VoiceSetup() {
  const { data } = useProviders();
  // Undefined means the server has not answered yet, which is not the same as having no voice.
  const available = data && data.available.tts.length > 0;
  useEffect(() => {
    if (available !== undefined) setServerVoice(available);
  }, [available]);
  return null;
}
