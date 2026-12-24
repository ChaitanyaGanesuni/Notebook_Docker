import { LinearGradient } from 'expo-linear-gradient';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { feel } from './haptics';
import { Icon, type IconName } from './Icon';
import { Pop, SPRING } from './motion';
import { ON_SUN, PARTNER, YOU } from './theme';

/** Signs made of lines stay lines; filled in they become blots. */
const LINES: ReadonlySet<IconName> = new Set(['check', 'arrow-right', 'arrows-clockwise']);

export type SunMode = 'idle' | 'listening' | 'speaking' | 'busy' | 'paused';

function Wave({ size, delay, active }: { size: number; delay: number; active: boolean }) {
  const at = useSharedValue(0);
  useEffect(() => {
    if (active) at.set(withDelay(delay, withRepeat(withTiming(1, { duration: 3000, easing: Easing.out(Easing.quad) }), -1)));
    else at.set(0);
  }, [active, at, delay]);
  const style = useAnimatedStyle(() => ({ opacity: at.get() === 0 ? 0 : 0.5 * (1 - at.get()), transform: [{ scale: 1 + at.get() * 0.62 }] }));
  return <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 1.5, borderColor: '#FFC48A' }, style]} />;
}

function Dot({ index }: { index: number }) {
  const still = useReducedMotion();
  const up = useSharedValue(0);
  useEffect(() => {
    if (!still) up.set(withDelay(index * 150, withRepeat(withSequence(withTiming(1, { duration: 330 }), withTiming(0, { duration: 330 }), withTiming(0, { duration: 340 })), -1)));
  }, [index, still, up]);
  const style = useAnimatedStyle(() => ({ opacity: 0.55 + 0.45 * up.get(), transform: [{ translateY: -7 * up.get() }] }));
  return <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: '#fff' }, style]} />;
}

/**
 * The microphone. A warm sun while it is yours, cool like the moon while your partner speaks, dim while everyone waits.
 * It swells with the loudness of your voice.
 */
export function Sun({ mode, level, size = 116, icon, label, hint, onPress, disabled, testID }: { mode: SunMode; level: SharedValue<number>; size?: number; icon?: IconName; label: string; hint?: string; onPress?: () => void; disabled?: boolean; testID?: string }) {
  const still = useReducedMotion();
  const press = useSharedValue(1);
  const cool = useSharedValue(mode === 'speaking' ? 1 : 0);
  const dim = useSharedValue(mode === 'busy' || mode === 'paused' ? 1 : 0);
  useEffect(() => {
    cool.set(withTiming(mode === 'speaking' ? 1 : 0, { duration: 420 }));
    dim.set(withTiming(mode === 'busy' || mode === 'paused' ? 1 : 0, { duration: 420 }));
  }, [cool, dim, mode]);
  const listening = mode === 'listening';
  const body = useAnimatedStyle(() => ({ transform: [{ scale: press.get() * (listening && !still ? 1 + level.get() * 0.13 : 1) }] }), [listening, still]);
  const corona = useAnimatedStyle(() => ({ opacity: listening ? 0.22 + level.get() * 0.3 : 0, transform: [{ scale: 1.1 + (still ? 0 : level.get() * 0.24) }] }), [listening, still]);
  const coolStyle = useAnimatedStyle(() => ({ opacity: cool.get() }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.get() }));
  const glyph = icon ?? (listening ? 'check' : mode === 'speaking' ? 'speaker-high' : mode === 'paused' ? 'play' : 'microphone');
  const fill = { position: 'absolute', inset: 0 } as const;
  const dark = mode === 'idle' || listening;

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View aria-hidden pointerEvents="none" style={{ position: 'absolute', width: size, height: size }}>
        <Wave size={size} delay={300} active={mode === 'idle' && !still && !disabled} />
        <Wave size={size} delay={1800} active={mode === 'idle' && !still && !disabled} />
        <Animated.View style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, backgroundColor: YOU[1] }, corona]} />
      </View>
      <Animated.View style={[{ borderRadius: size / 2, boxShadow: mode === 'speaking' ? '0 10px 44px rgba(70, 170, 230, 0.45)' : dark ? '0 10px 44px rgba(255, 96, 56, 0.5)' : '0 8px 30px rgba(0, 10, 16, 0.35)' }, body]}>
        <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled: !!disabled, busy: mode === 'busy' }} disabled={disabled || !onPress}
          onPressIn={() => press.set(withTiming(0.92, { duration: 90 }))}
          onPressOut={() => press.set(withSpring(1, SPRING))}
          onPress={() => {
            feel.tap();
            onPress?.();
          }}
          style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          <LinearGradient colors={[YOU[1], '#FF7A45', YOU[0]]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={fill} />
          <Animated.View style={[fill, coolStyle]}><LinearGradient colors={[PARTNER[1], '#46AEDD', PARTNER[0]]} start={{ x: 0.3, y: 0 }} end={{ x: 0.7, y: 1 }} style={fill} /></Animated.View>
          <Animated.View style={[fill, dimStyle]}><LinearGradient colors={['#2C5F6E', '#143D4B']} style={fill} /></Animated.View>
          <LinearGradient colors={['rgba(255,255,255,0.38)', 'rgba(255,255,255,0)']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: size * 0.5 }} />
          {mode === 'busy' ? <View style={{ flexDirection: 'row', gap: 7 }}>{[0, 1, 2].map((i) => <Dot key={i} index={i} />)}</View> : <Pop key={glyph}><Icon name={glyph} solid={!LINES.has(glyph)} size={size * (LINES.has(glyph) ? 0.42 : 0.38)} color={dark ? ON_SUN : mode === 'speaking' ? '#04202C' : '#fff'} /></Pop>}
        </Pressable>
      </Animated.View>
    </View>
  );
}
