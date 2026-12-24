import { createContext, use, useMemo, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { useSettings } from '@/lib/settings';

/**
 * Two voices, two lights: yours is warm like the sun, your partner's is cool like water.
 * Everything else is morning air and deep petrol ink. Warm colour outside the sky always means "you speaking".
 */
const light = {
  scheme: 'light' as 'light' | 'dark',
  bg: '#EEF5F4',
  surface: '#FFFFFF',
  sunken: '#DFEAEA',
  raised: '#FFFFFF',
  line: '#CBDBDC',
  ink: '#06232D',
  inkSoft: '#36525C',
  inkFaint: '#546D76',
  onInk: '#FFFFFF',
  warm: '#B53814',
  warmSoft: '#FFE7DC',
  you: '#FF5F3A',
  partner: '#167FA3',
  partnerSoft: '#D7EEF2',
  good: '#0F674A',
  goodSoft: '#D5F1E3',
  warn: '#795000',
  warnSoft: '#FBEDCB',
  bad: '#A3221D',
  badSoft: '#FBE3E0',
  series: '#1679A3',
  band: '#D3E8EC',
  grid: '#DBE6E7',
  shadow: 'rgba(6, 45, 58, 0.07)',
  scrim: 'rgba(3, 19, 27, 0.55)',
};
export type Colors = typeof light;
const dark: Colors = {
  scheme: 'dark',
  bg: '#05161E',
  surface: '#0C242F',
  sunken: '#13313D',
  raised: '#2A5464',
  line: '#1F4351',
  ink: '#ECF6F5',
  inkSoft: '#B0C8CC',
  inkFaint: '#89A6AD',
  onInk: '#05161E',
  warm: '#FFA182',
  warmSoft: '#3A231B',
  you: '#FF6B45',
  partner: '#5CC7D6',
  partnerSoft: '#103846',
  good: '#67D8A6',
  goodSoft: '#0F362A',
  warn: '#F3C468',
  warnSoft: '#352C13',
  bad: '#FF9D94',
  badSoft: '#3F201D',
  series: '#2C9AC4',
  band: '#123A49',
  grid: '#1A3945',
  shadow: 'rgba(0, 0, 0, 0)',
  scrim: 'rgba(0, 8, 12, 0.7)',
};

/** The learner's voice, from its deep to its bright end. */
export const YOU = ['#FF5636', '#FFB04E'] as const;
export const PARTNER = ['#2F86E8', '#62DCD4'] as const;
/** Ink on the warm light. */
export const ON_SUN = '#2E0D03';
/** Speaking always happens in the same deep room, whatever the theme. */
export const ROOM = { bg: '#04161F', text: '#FFFFFF', soft: 'rgba(232, 246, 246, 0.78)', mine: '#FFCBA0', glass: 'rgba(255, 255, 255, 0.13)', glassLine: 'rgba(255, 255, 255, 0.16)' } as const;

export const space = { xs: 4, s: 8, m: 12, l: 16, xl: 24, xxl: 32, xxxl: 48 } as const;
export const radius = { s: 12, m: 18, l: 26, pill: 999 } as const;
export const font = {
  display: 'Gabarito_700Bold',
  heading: 'Gabarito_600SemiBold',
  body: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  strong: 'InstrumentSans_600SemiBold',
} as const;
/** Comfortable reading width; wide screens get room around it instead of longer lines. */
export const CONTENT_WIDTH = 720;
export const WIDE_FROM = 900;

const Context = createContext<Colors>(light);
export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const { theme } = useSettings();
  const scheme = theme === 'system' ? (system ?? 'light') : theme;
  return <Context value={useMemo(() => (scheme === 'dark' ? dark : light), [scheme])}>{children}</Context>;
}
export const useColors = (): Colors => use(Context);

/** Components inside follow the dark sky behind them instead of the theme. */
const room: Colors = { ...dark, bg: 'transparent', surface: ROOM.glass, raised: 'rgba(255, 255, 255, 0.24)', sunken: ROOM.glass, line: ROOM.glassLine, ink: ROOM.text, inkSoft: ROOM.soft, inkFaint: 'rgba(232, 246, 246, 0.66)', onInk: '#06232D' };
/** The same for a bright sky. */
const day: Colors = { ...light, bg: 'transparent', surface: 'rgba(255, 255, 255, 0.5)', sunken: 'rgba(255, 255, 255, 0.42)', line: 'rgba(6, 35, 45, 0.16)', inkSoft: '#17404C', inkFaint: '#1F4A56' };
export function OnSky({ bright, children }: { bright?: boolean; children: ReactNode }) {
  return <Context value={bright ? day : room}>{children}</Context>;
}
