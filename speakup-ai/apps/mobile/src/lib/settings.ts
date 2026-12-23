import { useSyncExternalStore } from 'react';
import { localStore } from './localStore';

/** Choices that belong to this device rather than to the learner's account. */
export interface DeviceSettings {
  theme: 'system' | 'light' | 'dark';
  /** Show words while speaking, using the phone's or browser's own speech service. */
  captions: boolean;
  /** Open the microphone as soon as the partner stops talking. */
  autoListen: boolean;
  /** Send the answer after this much silence. 0 means only when tapped. */
  silenceSeconds: 0 | 3 | 5;
  /** Which voice reads the partner's lines. */
  voice: 'auto' | 'device' | 'server';
  voiceRate: number;
}
const DEFAULTS: DeviceSettings = { theme: 'system', captions: true, autoListen: true, silenceSeconds: 0, voice: 'auto', voiceRate: 1 };

let current = DEFAULTS;
const listeners = new Set<() => void>();

export async function loadSettings(): Promise<void> {
  try {
    const saved = await localStore.get('settings');
    if (saved) current = { ...DEFAULTS, ...(JSON.parse(saved) as Partial<DeviceSettings>) };
  } catch {
    // Unreadable settings are not worth blocking the app for.
  }
  listeners.forEach((fn) => fn());
}
export const deviceSettings = () => current;
export function updateSettings(patch: Partial<DeviceSettings>): void {
  current = { ...current, ...patch };
  listeners.forEach((fn) => fn());
  void localStore.set('settings', JSON.stringify(current));
}
export const useSettings = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => void listeners.delete(fn); }, deviceSettings, deviceSettings);
