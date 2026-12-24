import { useEffect, useState, type ReactNode } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

export const SPRING = { damping: 17, stiffness: 190, mass: 0.8 } as const;
export const SOFT = Easing.bezier(0.16, 1, 0.3, 1);

/** Comes up into place once. Siblings follow each other by their index. */
export function Rise({ index = 0, from = 18, children, style }: { index?: number; from?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const still = useReducedMotion();
  const at = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) at.set(withDelay(Math.min(index, 9) * 60, withTiming(1, { duration: 620, easing: SOFT })));
  }, [at, index, still]);
  const moving = useAnimatedStyle(() => ({ opacity: at.get(), transform: [{ translateY: (1 - at.get()) * from }] }));
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

/** Appears by growing a little, for small things such as icons and chips. */
export function Pop({ children, style, delay = 0 }: { children: ReactNode; style?: StyleProp<ViewStyle>; delay?: number }) {
  const still = useReducedMotion();
  const at = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) at.set(withDelay(delay, withSpring(1, SPRING)));
  }, [at, delay, still]);
  const moving = useAnimatedStyle(() => ({ opacity: Math.min(1, at.get() * 1.6), transform: [{ scale: 0.6 + 0.4 * at.get() }] }));
  return <Animated.View style={[style, moving]}>{children}</Animated.View>;
}

/** A pressable that gives way under the finger. Layout goes on `style`, looks on `inner`. */
export function Press({ style, inner, depth = 0.97, children, ...rest }: Omit<PressableProps, 'style' | 'children'> & { style?: StyleProp<ViewStyle>; inner?: StyleProp<ViewStyle> | ((s: { pressed: boolean }) => StyleProp<ViewStyle>); depth?: number; children: ReactNode }) {
  const scale = useSharedValue(1);
  const give = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  return (
    <Animated.View style={[style, give]}>
      <Pressable {...rest} onPressIn={(e) => { scale.set(withTiming(depth, { duration: 90 })); rest.onPressIn?.(e); }} onPressOut={(e) => { scale.set(withSpring(1, SPRING)); rest.onPressOut?.(e); }} style={inner}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

/** Counts up to a number when it first appears. */
export function useCount(target: number, ms = 1100): number {
  const still = useReducedMotion();
  const [shown, setShown] = useState(still ? target : 0);
  useEffect(() => {
    if (still) return;
    let frame = 0;
    let began = 0;
    const step = (now: number) => {
      began ||= now;
      const t = Math.min(1, (now - began) / ms);
      setShown(target * (1 - (1 - t) ** 4));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [ms, still, target]);
  return still ? target : shown;
}

/** 0 to 1 once, for drawings that reveal themselves. */
export function useReveal(ms = 1200, delay = 0) {
  const still = useReducedMotion();
  const at = useSharedValue(still ? 1 : 0);
  useEffect(() => {
    if (!still) at.set(withDelay(delay, withTiming(1, { duration: ms, easing: SOFT })));
  }, [at, delay, ms, still]);
  return at;
}
