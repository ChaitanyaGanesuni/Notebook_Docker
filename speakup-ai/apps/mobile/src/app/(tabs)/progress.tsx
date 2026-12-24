import { COMFORTABLE_WPM, type DashboardDto } from '@speakup/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Trend } from '@/charts';
import { SessionList } from '@/features/SessionList';
import { useDashboard } from '@/lib/queries';
import { Card, Choices, Failed, Loading, Meter, Notice, Screen, Section, T } from '@/ui';

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export default function Progress() {
  const router = useRouter();
  const [days, setDays] = useState<7 | 15 | 30>(7);
  const q = useDashboard(days);
  const d = q.data;
  return (
    <Screen title="Progress" onRefresh={() => void q.refetch()} refreshing={q.isRefetching}>
      <Choices label="Period" options={[{ value: 7, label: '7 days' }, { value: 15, label: '15 days' }, { value: 30, label: '30 days' }]} value={days} onChange={setDays} />
      {q.isPending ? <Loading /> : !d ? <Failed error={q.error} retry={() => void q.refetch()} /> : (
        <>
          {d.improvement ? (
            <Card style={{ gap: 18, padding: 22 }}>
              <T v="title">{headline(d.improvement)}</T>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
                {d.improvement.fluency !== null ? <Stat value={signed(d.improvement.fluency)} label="fluency points" /> : null}
                {d.improvement.responseMs !== null ? <Stat value={`${d.improvement.responseMs <= 0 ? '−' : '+'}${secs(Math.abs(d.improvement.responseMs))}`} label={d.improvement.responseMs <= 0 ? 'quicker to start' : 'slower to start'} /> : null}
                {d.improvement.wordsPerMinute !== null ? <Stat value={signed(d.improvement.wordsPerMinute)} label="words per minute" /> : null}
              </View>
              <T v="small" tone="inkFaint">{d.improvement.basis.replace(/ (?=\S+$)/, '\u00a0')}</T>
            </Card>
          ) : <Notice>After a few more sessions you will see here how you have changed since you began.</Notice>}

          <Trend title="Fluency" note="Higher is smoother" series={d.series} value={(x) => x.fluency} format={(v) => String(Math.round(v))} max={100} />
          <Trend title="Time to start answering" note="Lower is quicker" series={d.series} value={(x) => (x.responseMs === null ? null : x.responseMs / 1000)} format={(v) => `${v.toFixed(1)} s`} tick={(v) => `${Number(v.toFixed(1))} s`} />
          <Trend title="Long pauses per minute" note="Lower is smoother" series={d.series} value={(x) => x.longPausesPerMinute} format={(v) => v.toFixed(1)} tick={(v) => String(Number(v.toFixed(1)))} />
          <Trend title="Pace" note="Words per minute" series={d.series} value={(x) => x.wordsPerMinute} format={(v) => String(Math.round(v))} max={200} band={{ from: COMFORTABLE_WPM.min, to: COMFORTABLE_WPM.max, label: `Comfortable pace, ${COMFORTABLE_WPM.min} to ${COMFORTABLE_WPM.max}. Inside it, faster is not better.` }} />
          <Trend title="Minutes spoken" kind="bar" series={d.series} value={(x) => x.speakingMinutes} format={(v) => `${v} min`} tick={(v) => String(Number(v.toFixed(1)))} goal={{ value: d.today.goalMinutes, label: `Daily goal, ${d.today.goalMinutes} min` }} />

          {d.strengths.length || d.improvements.length ? (
            <Section title="Strong and weak points">
              <Card style={{ gap: 16 }}>
                {[...d.strengths, ...d.improvements.filter((i) => !d.strengths.some((s) => s.category === i.category))].map((x) => (
                  <View key={x.category} style={{ gap: 6 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="strong">{x.label}</T><T v="strong">{x.value}</T></View>
                    <Meter value={x.value / 100} label={`${x.label} ${x.value} out of 100`} />
                    <T v="small" tone="inkFaint">{d.strengths.some((s) => s.category === x.category) ? 'A strength' : 'Worth practising'}</T>
                  </View>
                ))}
              </Card>
            </Section>
          ) : null}

          <Section title="Totals">
            <Card style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 20 }}>
              <Stat value={`${d.totals.speakingMinutes}`} label="minutes spoken" />
              <Stat value={d.totals.words.toLocaleString()} label="words spoken" />
              <Stat value={String(d.totals.sessions)} label="sessions" />
              <Stat value={String(d.totals.exercises)} label="exercises done" />
              <Stat value={String(d.plan.completedDays)} label="training days done" />
              <Stat value={String(d.streak.longest)} label="longest streak, days" />
            </Card>
          </Section>
          {d.recentSessions.length ? <Section title="History" action={{ label: 'All sessions', onPress: () => router.push('/history') }}><SessionList sessions={d.recentSessions} /></Section> : null}
        </>
      )}
    </Screen>
  );
}
/** The one change worth reading first, in words. */
function headline(i: NonNullable<DashboardDto['improvement']>): string {
  if (i.responseMs !== null && i.responseMs <= -200) return `You start answering ${secs(-i.responseMs)} sooner than when you began.`;
  if (i.fluency !== null && i.fluency >= 3) return `Your fluency is ${i.fluency} points higher than when you began.`;
  if (i.fluency !== null && i.fluency <= -3) return 'Lately your speech has been less smooth than at the start. Shorter answers can help.';
  return 'You are holding steady since you began.';
}
const Stat = ({ value, label }: { value: string; label: string }) => <View style={{ minWidth: 84, flexGrow: 1, flexBasis: '27%' }}><T v="number">{value}</T><T v="small" tone="inkSoft">{label}</T></View>;
