import type { ReactNode } from 'react';
import { View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useColors } from './theme';

/** A share of a whole. The number inside carries the value; the ring only supports it. */
export function Ring({ value, size = 112, width = 9, children, color, label }: { value: number; size?: number; width?: number; children?: ReactNode; color?: string; label: string }) {
  const c = useColors();
  const r = (size - width) / 2;
  const around = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={c.sunken} strokeWidth={width} fill="none" />
        {v > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} stroke={color ?? c.series} strokeWidth={width} fill="none" strokeLinecap="round" strokeDasharray={`${around * v} ${around}`} /> : null}
      </Svg>
      {children}
    </View>
  );
}
