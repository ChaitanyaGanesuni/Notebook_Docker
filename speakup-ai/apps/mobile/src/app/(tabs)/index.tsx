import { TOPICS } from '@speakup/shared';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { SessionList } from '@/features/SessionList';
import { syncNow, useSyncState } from '@/features/solo';
import { useDashboard, useOnline, useProviders } from '@/lib/queries';
import { useMe } from '@/lib/session';
import { Button, Card, Failed, IconButton, Loading, Meter, Notice, Screen, Section, T } from '@/ui';
import { Orb } from '@/ui/Orb';
import { Ring } from '@/ui/Ring';

const greeting = (hour: number) => (hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export default function Home() {
  const router = useRouter();
  const { id, profile } = useMe();
  const dash = useDashboard(7);
  const providers = useProviders();
  const online = useOnline();
  const sync = useSyncState();
  const quiet = useSharedValue(0);
  const d = dash.data;

  // Begin with a topic they have not spoken about lately; the arrow offers another.
  const [skip, setSkip] = useState(0);
  const topic = useMemo(() => {
    const lately = new Set(d?.recentSessions.map((s) => s.subjectKey));
    const fresh = TOPICS.filter((t) => !lately.has(t.key));
    const pool = fresh.length ? fresh : TOPICS;
    return pool[(new Date().getDate() + skip) % pool.length]!;
  }, [d?.recentSessions, skip]);
  const partner = online && providers.data?.available.llm.length !== 0;
  const begin = () => (partner ? router.push(`/talk?mode=CONVERSATION&subject=${topic.key}`) : router.push('/solo?mode=THINK&subject=think-aloud'));

  const name = profile.displayName === 'there' ? '' : `, ${profile.displayName}`;
  return (
    <Screen onRefresh={() => void dash.refetch()} refreshing={dash.isRefetching}>
      <View style={{ gap: 4 }}>
        <T v="hero">{greeting(new Date().getHours())}{name}</T>
        <T tone="inkSoft">{d?.streak.activeToday ? 'You have already spoken today. More is welcome.' : d?.streak.current ? `Speak today to make it ${d.streak.current + 1} days in a row.` : 'One conversation is a good start.'}</T>
      </View>

      {!online ? <Notice kind="warn" action={{ label: 'Try again', onPress: () => void dash.refetch() }}>Your server cannot be reached. Solo exercises still work: recordings are kept on this device and sent later.</Notice> : null}
      {sync.waiting ? <Notice action={online && !sync.syncing ? { label: 'Send now', onPress: () => void syncNow(id).then(() => dash.refetch()) } : undefined}>{`${sync.waiting} ${sync.waiting === 1 ? 'recording is' : 'recordings are'} waiting on this device${sync.syncing ? ' and being sent now.' : '.'}`}</Notice> : null}

      <Card style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
        <Orb testID="start-speaking" mode="idle" level={quiet} label="Start speaking" hint={partner ? `Talk about ${topic.title}` : 'Think aloud for a minute'} onPress={begin} />
        <T v="title">Start speaking</T>
        {partner ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', justifyContent: 'center', paddingLeft: 46 }}>
            <View style={{ alignItems: 'center', flexShrink: 1 }}>
              <T v="strong">{topic.title}</T>
              <T v="small" tone="inkSoft" style={{ textAlign: 'center' }}>{topic.blurb}</T>
            </View>
            <IconButton icon="refresh-cw" size={18} tone="inkSoft" label="Suggest another topic" onPress={() => setSkip((n) => n + 1)} />
          </View>
        ) : (
          <T v="small" tone="inkSoft" style={{ textAlign: 'center', maxWidth: 340 }}>{online ? 'No AI model is connected, so this starts a solo exercise. See Settings, AI providers.' : 'Think aloud for one minute.'}</T>
        )}
      </Card>

      {dash.isPending ? <Loading /> : dash.error || !d ? <Failed error={dash.error} retry={() => void dash.refetch()} /> : (
        <>
          <Card>
            <View style={{ gap: 2 }}>
              <T v="label" tone="inkSoft">{d.plan.finished ? 'Plan complete' : `Day ${d.plan.day} of ${d.plan.totalDays}`}</T>
              <T v="heading">{d.plan.finished ? 'You finished all 30 days' : d.plan.title}</T>
            </View>
            <Button kind="secondary" icon={d.plan.finished ? 'calendar' : 'play'} label={d.plan.finished ? 'See your plan' : 'Continue today’s training'} onPress={() => router.push(d.plan.finished ? '/plan' : `/lesson/${d.plan.day}`)} />
            <View style={{ gap: 8, paddingTop: 4 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                <T v="small">Daily goal</T>
                <T v="small" tone="inkSoft">{d.today.speakingMinutes} of {d.today.goalMinutes} min spoken</T>
              </View>
              <Meter value={d.today.speakingMinutes / d.today.goalMinutes} label="Daily speaking goal" />
            </View>
          </Card>

          <Section title="Your speaking" action={{ label: 'See progress', onPress: () => router.push('/progress') }}>
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
              <Ring value={(d.recent.fluency ?? 0) / 100} label={d.recent.fluency === null ? 'No fluency score yet' : `Fluency ${d.recent.fluency} out of 100`}>
                <T v="number">{d.recent.fluency ?? '–'}</T>
                <T v="label" tone="inkSoft">Fluency</T>
              </Ring>
              <View style={{ flex: 1, minWidth: 180, gap: 10 }}>
                <Fact label="Time to start answering" value={d.recent.responseMs === null ? '–' : secs(d.recent.responseMs)} />
                <Fact label="Pace" value={d.recent.wordsPerMinute === null ? '–' : `${d.recent.wordsPerMinute} words/min`} />
                <Fact label="Days in a row" value={String(d.streak.current)} />
                <Fact label="Spoken in total" value={`${d.totals.speakingMinutes} min`} />
              </View>
            </Card>
            {d.nextTarget ? <Notice>{`Your target: ${d.nextTarget}`}</Notice> : null}
          </Section>

          {d.recentSessions.length ? <Section title="Recent sessions" action={{ label: 'All sessions', onPress: () => router.push('/history') }}><SessionList sessions={d.recentSessions.slice(0, 3)} /></Section> : null}
        </>
      )}
    </Screen>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
      <T v="small" tone="inkSoft" style={{ flexShrink: 1 }}>{label}</T>
      <T v="strong" style={{ fontSize: 15 }}>{value}</T>
    </View>
  );
}
