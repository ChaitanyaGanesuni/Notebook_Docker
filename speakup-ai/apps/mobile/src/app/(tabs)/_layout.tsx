import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '@/ui';
import { font, useColors, WIDE_FROM } from '@/ui/theme';

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Home', icon: 'home' },
  { name: 'practice', title: 'Practice', icon: 'mic' },
  { name: 'plan', title: 'Plan', icon: 'calendar' },
  { name: 'progress', title: 'Progress', icon: 'bar-chart-2' },
  { name: 'settings', title: 'Settings', icon: 'sliders' },
];

export default function TabLayout() {
  const c = useColors();
  const { bottom } = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const wide = width >= WIDE_FROM;
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: c.bg },
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarActiveTintColor: c.ink,
        tabBarInactiveTintColor: c.inkFaint,
        tabBarActiveBackgroundColor: wide ? c.sunken : undefined,
        tabBarLabelStyle: { fontFamily: font.medium, fontSize: wide ? 15 : 12, lineHeight: wide ? 20 : 16 },
        tabBarStyle: wide ? { backgroundColor: c.bg, borderRightColor: c.line, borderRightWidth: 1, paddingTop: 24, width: 220, minWidth: 0 } : { backgroundColor: c.surface, borderTopColor: c.line, height: 53 + 16 * fontScale + bottom, paddingTop: 6, paddingBottom: bottom + 6 },
      }}>
      {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title, tabBarIcon: ({ color }) => <Icon name={t.icon} size={21} color={color as string} /> }} />)}
    </Tabs>
  );
}
