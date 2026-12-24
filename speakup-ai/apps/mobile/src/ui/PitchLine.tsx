import { useId, useState } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { T } from './index';
import { useReveal } from './motion';
import { radius, ROOM, YOU } from './theme';

const HEIGHT = 92;
/** The melody of one phrase. Gaps are places without a voice tone, such as "s" and "t". */
export function PitchLine({ contour }: { contour: (number | null)[] }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [width, setWidth] = useState(0);
  const reveal = useReveal(1400, 250);
  const window = useAnimatedStyle(() => ({ width: reveal.get() * width }), [width]);
  const known = contour.filter((v): v is number => v !== null);
  if (known.length < 4) return null;
  const min = Math.min(...known);
  const span = Math.max(4, Math.max(...known) - min);
  const x = (i: number) => ((i / (contour.length - 1)) * (width - 32) + 16).toFixed(1);
  const y = (v: number) => (HEIGHT - 16 - ((v - min) / span) * (HEIGHT - 32)).toFixed(1);
  // The voiced parts are drawn solid. A thin line leads the eye across the gaps between them.
  let sung = '';
  let bridge = '';
  let before: number | null = null;
  contour.forEach((v, i) => {
    if (v === null) return;
    const joined = before === i - 1;
    // The tiny step makes a tone of a single reading visible as a dot.
    sung += joined ? `L${x(i)} ${y(v)}` : `M${x(i)} ${y(v)}h0.01`;
    if (!joined && before !== null) bridge += `M${x(before)} ${y(contour[before]!)}L${x(i)} ${y(v)}`;
    before = i;
  });
  return (
    <View style={{ gap: 8 }}>
      <T v="label" tone="inkSoft">The melody of your voice, start to end</T>
      <View aria-hidden onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT, borderRadius: radius.m, backgroundColor: ROOM.bg, overflow: 'hidden' }}>
        <Animated.View style={[{ height: HEIGHT, overflow: 'hidden' }, window]}>
          <Svg width={width} height={HEIGHT}>
            <Defs><LinearGradient id={id} gradientUnits="userSpaceOnUse" x1={0} y1={HEIGHT} x2={0} y2={0}><Stop offset="0" stopColor={YOU[0]} /><Stop offset="1" stopColor={YOU[1]} /></LinearGradient></Defs>
            <Path d={bridge} stroke={ROOM.mine} strokeOpacity={0.4} strokeWidth={1.5} strokeDasharray="1 5" strokeLinecap="round" fill="none" />
            <Path d={sung} stroke={`url(#${id})`} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          </Svg>
        </Animated.View>
      </View>
    </View>
  );
}
