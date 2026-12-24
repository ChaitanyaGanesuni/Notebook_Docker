import { useId, useMemo, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { resample } from '@speakup/shared';
import { useReveal } from './motion';
import { YOU } from './theme';

/** A closed ribbon around a middle line: wide where the voice was strong, a thread where it was silent. */
export function ribbon(answer: readonly number[], width: number, height: number, thread = 1.5): string {
  if (answer.length < 2) return '';
  const values = [0, ...answer, 0];
  const mid = height / 2;
  const half = values.map((v) => Math.max(thread / 2, (v / 100) * (mid - 1)));
  const x = (i: number) => (i / Math.max(1, values.length - 1)) * width;
  const edge = (sign: 1 | -1, order: number[]) =>
    order.map((i, n) => {
      const y = mid + sign * half[i]!;
      if (!n) return `${sign === -1 ? 'M' : 'L'}${x(i).toFixed(1)} ${y.toFixed(1)}`;
      const before = order[n - 1]!;
      return `Q${x(before).toFixed(1)} ${(mid + sign * half[before]!).toFixed(1)} ${((x(before) + x(i)) / 2).toFixed(1)} ${((mid + sign * half[before]! + y) / 2).toFixed(1)}`;
    }).join('') + `L${x(order.at(-1)!).toFixed(1)} ${(mid + sign * half[order.at(-1)!]!).toFixed(1)}`;
  const forward = values.map((_, i) => i);
  return `${edge(-1, forward)}${edge(1, [...forward].reverse())}Z`;
}

/** The learner's own voice, drawn from the loudness of their recording. */
export function Voiceprint({ values, height = 72, points, animate, color, style }: { values: readonly number[]; height?: number; points?: number; animate?: boolean; color?: string; style?: StyleProp<ViewStyle> }) {
  const [width, setWidth] = useState(0);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const n = points ?? Math.max(12, Math.min(values.length, Math.round(width / 2.6)));
  // Three shapes inside each other: the voice glows from its middle.
  const layers = useMemo(() => {
    const shape = resample(values, n);
    return width ? ([[1, 0.34], [0.62, 0.55], [0.3, 1]] as const).map(([scale, opacity]) => ({ opacity, d: ribbon(shape.map((v) => v * scale), width, height) })) : [];
  }, [values, n, width, height]);
  const reveal = useReveal(1700, 200);
  const window = useAnimatedStyle(() => ({ width: animate ? reveal.get() * width : width }), [animate, width]);
  const head = useAnimatedStyle(() => ({ opacity: animate && reveal.get() < 0.995 ? 1 : 0, transform: [{ translateX: reveal.get() * width - 4 }] }), [animate, width]);
  if (values.length < 4) return null;
  return (
    <View aria-hidden onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={[{ height, justifyContent: 'center' }, style]}>
      <Animated.View style={[{ height, overflow: 'hidden' }, window]}>
        <Svg width={width} height={height}>
          <Defs><LinearGradient id={id} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={YOU[0]} /><Stop offset="1" stopColor={YOU[1]} /></LinearGradient></Defs>
          {layers.map((l) => <Path key={l.opacity} d={l.d} fill={color ?? `url(#${id})`} opacity={l.opacity} />)}
        </Svg>
      </Animated.View>
      {animate ? <Animated.View style={[{ position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: '#fff' }, head]} /> : null}
    </View>
  );
}
