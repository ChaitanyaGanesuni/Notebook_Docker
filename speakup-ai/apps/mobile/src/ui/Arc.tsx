import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { YOU } from './theme';

const Ring = Animated.createAnimatedComponent(Circle);
/** Time around the sun. The numbers beside it say the same, so this is only for the eye. */
export function Arc({ size, value, done }: { size: number; value: number; done?: boolean }) {
  const r = size / 2 - 4;
  const round = 2 * Math.PI * r;
  const at = useSharedValue(value);
  useEffect(() => {
    // The clock ticks four times a second; moving linearly in between makes it flow.
    at.set(withTiming(value, { duration: 260, easing: Easing.linear }));
  }, [at, value]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: round * (1 - at.get()) }), [round]);
  const out = (size - (size - 34)) / 2;
  return (
    <View aria-hidden pointerEvents="none" style={{ position: 'absolute', top: -out, left: -out }}>
      <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.18)" strokeWidth={5} fill="none" />
        <Ring cx={size / 2} cy={size / 2} r={r} stroke={done ? '#FFF1DA' : YOU[1]} strokeWidth={5} strokeLinecap="round" fill="none" strokeDasharray={[round, round]} animatedProps={props} />
      </Svg>
    </View>
  );
}
