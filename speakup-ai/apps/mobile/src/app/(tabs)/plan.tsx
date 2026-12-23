import { CURRICULUM, WEEKS, type PlanDayDto } from '@speakup/shared';
import { useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { api } from '@/lib/api';
import { usePlan, useRefreshAll } from '@/lib/queries';
import { Button, Failed, Icon, Loading, Meter, Screen, Section, T, useAsk } from '@/ui';
import { radius, useColors } from '@/ui/theme';

export default function Plan() {
  const router = useRouter();
  const q = usePlan();
  const refresh = useRefreshAll();
  const ask = useAsk();
  if (q.isPending) return <Screen title="Your 30 days"><Loading /></Screen>;
  if (!q.data) return <Screen title="Your 30 days"><Failed error={q.error} retry={() => void q.refetch()} /></Screen>;
  const { days, currentDay, finished } = q.data;
  const done = days.filter((d) => d.status === 'COMPLETED').length;
  const restart = async () => {
    const yes = await ask({ title: 'Start again from day 1?', body: 'Your history, scores and words stay. The new plan starts from your current level.', actions: [{ label: 'Start again', kind: 'primary', value: 'yes' }, { label: 'Cancel', kind: 'quiet', value: 'no' }] });
    if (yes === 'yes') {
      await api.json('POST', '/plan/restart').catch(() => undefined);
      await refresh();
    }
  };
  return (
    <Screen title="Your 30 days" subtitle={finished ? 'All 30 days are done. You can repeat any of them.' : 'Each day adapts to how the last ones went.'} onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <View style={{ gap: 8 }}>
        <Meter value={done / days.length} label="Plan progress" />
        <T v="small" tone="inkSoft">{`${done} of ${days.length} days complete`}</T>
      </View>
      {finished ? null : <Button label={`Continue day ${currentDay}`} icon="play" onPress={() => router.push(`/lesson/${currentDay}`)} />}
      {WEEKS.map((w) => (
        <Section key={w.week} title={`Week ${w.week}: ${w.title}`}>
          <T v="small" tone="inkSoft" style={{ marginTop: -8 }}>{w.focus}</T>
          <View style={{ gap: 8 }}>{days.filter((d) => d.week === w.week).map((d) => <Day key={d.day} d={d} current={d.day === currentDay && !finished} />)}</View>
        </Section>
      ))}
      <Button kind="quiet" icon="rotate-ccw" label="Start again from day 1" onPress={() => void restart()} />
    </Screen>
  );
}

function Day({ d, current }: { d: PlanDayDto; current: boolean }) {
  const c = useColors();
  const router = useRouter();
  const locked = d.status === 'LOCKED';
  const complete = d.status === 'COMPLETED';
  return (
    <Pressable accessibilityRole="button" disabled={locked} accessibilityState={{ disabled: locked }} onPress={() => router.push(`/lesson/${d.day}`)}
      accessibilityLabel={`Day ${d.day}, ${d.title}. ${complete ? `Complete${d.score !== null ? `, score ${d.score}` : ''}` : locked ? 'Opens after the day before it' : 'Open'}`}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: radius.m, backgroundColor: locked ? 'transparent' : pressed ? c.sunken : c.surface, borderWidth: current ? 2 : 1, borderColor: current ? c.ink : c.line })}>
      <T v="number" tone={locked ? 'inkFaint' : 'ink'} style={{ width: 40, fontSize: 22 }}>{d.day}</T>
      <View style={{ flex: 1 }}>
        <T v="strong" tone={locked ? 'inkSoft' : 'ink'}>{d.title}</T>
        {current ? <T v="small" tone="inkSoft">{CURRICULUM[d.day - 1]?.coaching}</T> : null}
      </View>
      {complete ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>{d.score !== null ? <T v="strong">{d.score}</T> : null}<Icon name="check" size={18} tone="good" /></View> : locked ? <Icon name="lock" size={16} tone="inkFaint" /> : <Icon name="chevron-right" size={18} tone="inkFaint" />}
    </Pressable>
  );
}
