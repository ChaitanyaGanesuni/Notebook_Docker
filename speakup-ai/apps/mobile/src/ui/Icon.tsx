import Svg, { Path } from 'react-native-svg';
import { View } from 'react-native';
import { ICONS, type IconName } from './icons';
import { useColors } from './theme';

export type { IconName };
export type Tone = 'ink' | 'inkSoft' | 'inkFaint' | 'warm' | 'good' | 'warn' | 'bad' | 'onInk' | 'partner';

/** Always decoration: the words beside it carry the meaning, so screen readers skip it. */
export function Icon({ name, size = 20, tone = 'ink', color, solid }: { name: IconName; size?: number; tone?: Tone; color?: string; solid?: boolean }) {
  const c = useColors();
  return (
    <View aria-hidden accessible={false} importantForAccessibility="no-hide-descendants" style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 256 256"><Path d={ICONS[name][solid ? 1 : 0]} fill={color ?? c[tone]} /></Svg>
    </View>
  );
}
