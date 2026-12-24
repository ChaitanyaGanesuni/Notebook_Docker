import type { Tabs } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, T, type IconName } from './index';
import { Press, SPRING } from './motion';
import { font, useColors } from './theme';

type Props = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];
export type TabItem = { name: string; title: string; icon: IconName };

/** A light moves to the tab you open: along the bottom on a phone, down the side on a wide screen. */
export function TabBar({ state, emitter, navigateToTab, items, wide }: Props & { items: TabItem[]; wide: boolean }) {
  const c = useColors();
  const { bottom, top } = useSafeAreaInsets();
  const still = useReducedMotion();
  const [width, setWidth] = useState(0);
  const at = useSharedValue(state.index);
  useEffect(() => {
    at.set(still ? state.index : withSpring(state.index, SPRING));
  }, [at, state.index, still]);
  const each = width / items.length;
  const pill = useAnimatedStyle(() => ({ transform: wide ? [{ translateY: at.get() * 56 }] : [{ translateX: at.get() * each + each / 2 - 32 }] }), [each, wide]);
  const go = (index: number) => {
    const route = state.routes[index]!;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (state.index !== index && !event.defaultPrevented) navigateToTab(route.key);
  };
  return (
    <View style={wide ? { width: 224, paddingTop: top + 28, paddingHorizontal: 14, gap: 26, backgroundColor: c.surface } : { backgroundColor: c.surface, paddingBottom: bottom + 6, paddingTop: 8, boxShadow: `0 -8px 30px ${c.shadow}` }}>
      {wide ? <T v="title" style={{ paddingLeft: 14 }}>SpeakUp</T> : null}
      <View accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: wide ? 'column' : 'row' }}>
        {width ? <Animated.View style={[{ position: 'absolute', left: 0, top: 0, backgroundColor: c.sunken }, wide ? { width, height: 52, borderRadius: 26 } : { width: 64, height: 34, borderRadius: 17 }, pill]} /> : null}
        {items.map((t, i) => {
          const on = state.index === i;
          return (
            <Press key={t.name} accessibilityRole="tab" accessibilityLabel={t.title} accessibilityState={{ selected: on }} aria-selected={on} onPress={() => go(i)} depth={0.93} style={wide ? { height: 56 } : { flex: 1 }}
              inner={wide ? { height: 52, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 18 } : { alignItems: 'center', gap: 4, minHeight: 56 }}>
              <View style={{ height: 34, justifyContent: 'center' }}><Icon name={t.icon} size={23} solid={on} tone={on ? 'ink' : 'inkFaint'} /></View>
              <T v="label" tone={on ? 'ink' : 'inkFaint'} style={[wide ? { fontSize: 15.5, lineHeight: 20 } : { fontSize: 12.5, lineHeight: 16 }, on && { fontFamily: font.strong }]}>{t.title}</T>
            </Press>
          );
        })}
      </View>
    </View>
  );
}
