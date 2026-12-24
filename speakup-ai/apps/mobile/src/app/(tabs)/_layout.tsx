import { Tabs } from 'expo-router';
import { useWindowDimensions } from 'react-native';
import { TabBar, type TabItem } from '@/ui/TabBar';
import { useColors, WIDE_FROM } from '@/ui/theme';

const TABS: TabItem[] = [
  { name: 'index', title: 'Today', icon: 'sun-horizon' },
  { name: 'practice', title: 'Practice', icon: 'microphone-stage' },
  { name: 'plan', title: 'Plan', icon: 'path' },
  { name: 'progress', title: 'Progress', icon: 'chart-bar' },
];

export default function TabLayout() {
  const c = useColors();
  const wide = useWindowDimensions().width >= WIDE_FROM;
  return (
    <Tabs tabBar={(props) => <TabBar {...props} items={TABS} wide={wide} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg }, tabBarPosition: wide ? 'left' : 'bottom', animation: 'fade' }}>
      {TABS.map((t) => <Tabs.Screen key={t.name} name={t.name} options={{ title: t.title }} />)}
    </Tabs>
  );
}
