import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { SOFT } from './motion';
import { PARTNER, YOU } from './theme';

const W = 200;
const H = 80;
const wave = (fn: (t: number) => number, from = 0, to = 1) => Array.from({ length: 61 }, (_, i) => from + ((to - from) * i) / 60).map((t, i) => `${i ? 'L' : 'M'}${(t * W).toFixed(1)} ${(H / 2 - fn(t) * (H / 2 - 4)).toFixed(1)}`).join('');
const bump = (t: number) => Math.sin(Math.PI * t);
type Stroke = [d: string, color: string, width?: number];

/** Each way of practising as a voice line: two voices crossing, a voice under pressure, a voice that grows. */
const MOTIFS = {
  conversation: [[wave((t) => bump(t) * Math.sin(t * 13)), YOU[0]], [wave((t) => bump(t) * Math.sin(t * 13 + Math.PI)), PARTNER[1]], [wave((t) => bump(t) * 0.5 * Math.sin(t * 13)), YOU[1], 1.5], [wave((t) => bump(t) * 0.5 * Math.sin(t * 13 + Math.PI)), PARTNER[0], 1.5]],
  workplace: [0, 1, 2, 3, 4].map((i): Stroke => [`M${5 + i * 38} ${H - 8}V${H - 20 - [10, 26, 18, 40, 52][i]!}`, i % 2 ? PARTNER[1] : YOU[i > 2 ? 0 : 1], 9]),
  interview: [0, 1, 2, 3].map((i): Stroke => [wave((t) => (0.95 - i * 0.24) * (Math.abs(t - 0.5) * 2) ** 1.6 * Math.sin(t * 17 + i * 0.35)), i % 2 ? PARTNER[1] : YOU[i ? 1 : 0], i ? 1.5 : 2.5]),
  think: Array.from({ length: 11 }, (_, i): Stroke => {
    const a = Math.PI * (1 + i / 10);
    const r = 30 + (i % 2) * 24;
    return [`M${100 + Math.cos(a) * 18} ${H - 4 + Math.sin(a) * 18}L${100 + Math.cos(a) * (r + 14)} ${H - 4 + Math.sin(a) * r}`, i % 2 ? YOU[0] : YOU[1], 4];
  }),
  speech: [[wave((t) => t ** 1.5 * Math.sin(t * 24)), YOU[0]], [wave((t) => t ** 1.5 * 0.72 * Math.sin(t * 24)), YOU[1], 1.5], [wave((t) => t ** 1.5 * 0.42 * Math.sin(t * 24)), YOU[1], 1.5]],
  pronunciation: [[wave((t) => -0.6 + 1.4 * Math.sin(t * 2.1) ** 2 * (0.5 + t * 0.5), 0.04, 0.3), YOU[0], 5], [wave((t) => -0.2 + 0.7 * Math.sin(t * 5), 0.4, 0.62), YOU[1], 5], [wave((t) => -0.7 + (t - 0.7) * 5.2, 0.72, 0.96), YOU[0], 5]],
  words: [74, 118, 52].map((w, i): Stroke => [`M${5 + i * 18} ${18 + i * 22}h${w}`, [YOU[0], YOU[1], PARTNER[1]][i]!, 9]),
} satisfies Record<string, Stroke[]>;
export type MotifName = keyof typeof MOTIFS;

const Line = Animated.createAnimatedComponent(Path);
function Drawn({ d, color, width = 2.5, index }: { d: string; color: string; width?: number; index: number }) {
  const still = useReducedMotion();
  const left = useSharedValue(still ? 0 : 900);
  useEffect(() => {
    if (!still) left.set(withDelay(200 + index * 90, withTiming(0, { duration: 1500, easing: SOFT })));
  }, [index, left, still]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: left.get() }));
  return <Line d={d} stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={[900, 900]} animatedProps={props} />;
}

export function Motif({ name, width = '100%', height = 64 }: { name: MotifName; width?: number | `${number}%`; height?: number }) {
  return <View aria-hidden style={{ width, height }}><Svg width="100%" height={height} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMinYMid meet">{MOTIFS[name].map(([d, color, w], i) => <Drawn key={i} index={i} d={d} color={color} width={w} />)}</Svg></View>;
}
