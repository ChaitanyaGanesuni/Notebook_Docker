import { LinearGradient } from 'expo-linear-gradient';
import { memo, useEffect } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useFrameCallback, useReducedMotion, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { Icon, type IconName } from './index';
import { useColors } from './theme';

export type OrbMode = 'idle' | 'listening' | 'speaking' | 'busy' | 'paused';

const BARS = 48;
/** Fixed per-bar character, so the ring looks like a voice and not like a clock. */
const WEIGHT = Array.from({ length: BARS }, (_, i) => 0.45 + 0.55 * Math.abs(Math.sin(i * 2.4) * Math.cos(i * 0.7)));

const Bar = memo(function Bar({ index, size, power, clock, color }: { index: number; size: number; power: SharedValue<number>; clock: SharedValue<number>; color: string }) {
  const reach = size * 0.17;
  const style = useAnimatedStyle(() => {
    const wobble = 0.55 + 0.45 * Math.sin(clock.get() * (0.004 + (index % 5) * 0.0011) + index * 1.7);
    return { transform: [{ rotate: `${(index / BARS) * 360}deg` }, { translateY: -(size / 2 + 10 + reach / 2) }, { scaleY: 0.14 + 0.86 * Math.min(1, power.get() * WEIGHT[index]! * wobble * 1.7) }] };
  });
  return <Animated.View style={[{ position: 'absolute', width: 3, height: reach, borderRadius: 2, backgroundColor: color }, style]} />;
});

/**
 * The microphone. Its ring follows the loudness of the learner's voice while listening;
 * while the partner speaks it moves at a steady pace, because that sound is not measured.
 */
export function Orb({ mode, level, size = 124, icon, label, hint, onPress, disabled, testID }: { mode: OrbMode; level: SharedValue<number>; size?: number; icon?: IconName; label: string; hint?: string; onPress?: () => void; disabled?: boolean; testID?: string }) {
  const c = useColors();
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  const power = useSharedValue(0);
  const press = useSharedValue(1);
  const moving = mode === 'listening' || mode === 'speaking';

  const frame = useFrameCallback((f) => {
    if (!still) clock.set(f.timeSinceFirstFrame);
    const target = mode === 'listening' ? level.get() : mode === 'speaking' ? 0.42 : 0;
    // Rises with the voice, falls a little slower, like a level meter.
    power.set(power.get() + (target - power.get()) * (target > power.get() ? 0.45 : 0.12));
  }, false);
  useEffect(() => {
    frame.setActive(moving);
    if (!moving) power.set(withSpring(0));
  }, [frame, moving, power]);

  const scale = useAnimatedStyle(() => ({ transform: [{ scale: press.get() * (1 + (still ? 0 : power.get() * 0.05)) }] }));
  const outer = size * 1.34 + 24;
  const quiet = mode === 'speaking' || mode === 'busy';
  const glyph = icon ?? (mode === 'listening' ? 'check' : mode === 'speaking' ? 'volume-2' : mode === 'paused' ? 'play' : 'mic');

  return (
    <View style={{ width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
      <View aria-hidden style={{ position: 'absolute', width: outer, height: outer, alignItems: 'center', justifyContent: 'center' }}>
        {WEIGHT.map((_, i) => <Bar key={i} index={i} size={size} power={power} clock={clock} color={mode === 'listening' ? c.orb[0] : mode === 'speaking' ? c.inkSoft : c.line} />)}
      </View>
      <Animated.View style={scale}>
        <Pressable
          testID={testID}
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityHint={hint}
          accessibilityState={{ disabled: !!disabled, busy: mode === 'busy' }}
          disabled={disabled || !onPress}
          onPressIn={() => press.set(withSpring(0.95))}
          onPressOut={() => press.set(withSpring(1))}
          onPress={onPress}
          style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: c.sunken, borderWidth: quiet ? 1 : 0, borderColor: c.line }}>
          {quiet ? null : <LinearGradient colors={c.orb} start={{ x: 0.15, y: 0 }} end={{ x: 0.85, y: 1 }} style={{ position: 'absolute', inset: 0 }} />}
          {mode === 'busy' ? <ActivityIndicator size="large" color={c.inkSoft} /> : <Icon name={glyph} size={size * 0.33} color={quiet ? c.ink : c.onOrb} />}
        </Pressable>
      </Animated.View>
    </View>
  );
}
