import Constants from 'expo-constants';
import { Platform } from 'react-native';

const DEV_PORT = 4000;

/** Where to look for the server before the learner has said anything. */
export function defaultServerUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL;
  if (configured) return normalizeServerUrl(configured) ?? '';
  if (Platform.OS === 'web') {
    // Served by the API itself in production; by Expo on another port while developing.
    const { protocol, hostname, origin } = window.location;
    return __DEV__ ? `${protocol}//${hostname}:${DEV_PORT}` : origin;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:${DEV_PORT}` : '';
}

/** Accepts what people type: "192.168.1.5:4000", "my.server.com/". Returns null when it cannot be an address. */
export function normalizeServerUrl(input: string): string | null {
  const text = input.trim().replace(/\/+$/, '');
  if (!text) return null;
  const local = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|[\w-]+\.local\b)/i.test(text);
  const withScheme = /^https?:\/\//i.test(text) ? text : `${local ? 'http' : 'https'}://${text}`;
  const m = /^(https?):\/\/([a-z0-9.-]+|\[[0-9a-f:]+\])(:\d{1,5})?(\/[\w./-]*)?$/i.exec(withScheme);
  return m ? `${m[1]!.toLowerCase()}://${m[2]!.toLowerCase()}${m[3] ?? ''}${m[4] ?? ''}` : null;
}
