import { createContext, use, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { useSettings } from '@/lib/settings';

/**
 * Cool paper and ink; the only warm thing on screen is the microphone, because speaking is the only thing that matters.
 * The gradient appears on the orb and nowhere else.
 */
const light = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#F4F6F8',
  surface: '#FFFFFF',
  sunken: '#E9EEF2',
  line: '#D9E0E6',
  ink: '#10202B',
  inkSoft: '#445663',
  inkFaint: '#5F717E',
  onInk: '#FFFFFF',
  warm: '#B4361A',
  warmSoft: '#FFE9E1',
  orb: ['#FF6B4A', '#FFB25E'] as const,
  onOrb: '#2B0D04',
  good: '#176B41',
  goodSoft: '#DDF3E6',
  warn: '#815100',
  warnSoft: '#FCEFD2',
  bad: '#A8241C',
  badSoft: '#FCE5E3',
  series: '#257DE0',
  band: '#DCE9F8',
  grid: '#E3E9EE',
  shadow: 'rgba(16, 32, 43, 0.06)',
  scrim: 'rgba(16, 32, 43, 0.45)',
};
export type Colors = typeof light;
const dark: Colors = {
  scheme: 'dark',
  bg: '#0C151C',
  surface: '#14212B',
  sunken: '#1C2C38',
  line: '#2A3C49',
  ink: '#EEF3F6',
  inkSoft: '#B4C2CC',
  inkFaint: '#8FA1AE',
  onInk: '#0C151C',
  warm: '#FF9B7E',
  warmSoft: '#3A211A',
  orb: ['#FF6B4A', '#FFB25E'] as const,
  onOrb: '#2B0D04',
  good: '#6BD39B',
  goodSoft: '#153325',
  warn: '#F0BE62',
  warnSoft: '#35290F',
  bad: '#FF9C94',
  badSoft: '#3D1D1B',
  series: '#338CED',
  band: '#1B2F44',
  grid: '#22333F',
  shadow: 'rgba(0, 0, 0, 0)',
  scrim: 'rgba(0, 0, 0, 0.6)',
};

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { s: 8, m: 14, l: 20, pill: 999 } as const;
export const font = {
  display: 'BricolageGrotesque_700Bold',
  heading: 'BricolageGrotesque_600SemiBold',
  body: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  strong: 'InstrumentSans_600SemiBold',
} as const;
/** Comfortable reading width; wide screens get room around it instead of longer lines. */
export const CONTENT_WIDTH = 760;
export const WIDE_FROM = 900;

const Context = createContext<Colors>(light);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const { theme } = useSettings();
  const scheme = theme === 'system' ? (system ?? 'light') : theme;
  return <Context value={useMemo(() => (scheme === 'dark' ? dark : light), [scheme])}>{children}</Context>;
}
export const useColors = (): Colors => use(Context);
