import { TOPICS, type DashboardDto } from '@speakup/shared';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SessionList } from '@/features/SessionList';
import { syncNow, useSyncState } from '@/features/solo';
import { useDashboard, useLesson, useOnline, useProviders } from '@/lib/queries';
import { useMe } from '@/lib/session';
import { inkOnSky, restingLight } from '@/sky/light';
import { Sky } from '@/sky/Sky';
import { Card, Failed, Icon, IconButton, Loading, Meter, Notice, PressCard, Screen, Section, T } from '@/ui';
import { Pop, Rise, useCount } from '@/ui/motion';
import { useStatusBar } from '@/ui/statusBar';
import { Sun } from '@/ui/Sun';
import { CONTENT_WIDTH, OnSky, useColors, YOU } from '@/ui/theme';

const greeting = (hour: number) => (hour < 5 ? 'Good evening' : hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening');
const SUN_SIZE = 124;
const minutes = (n: number) => String(Math.round(n * 10) / 10);

export default function Home() {
  const router = useRouter();
  const { id, profile } = useMe();
  const dash = useDashboard(7);
  const providers = useProviders();
  const online = useOnline();
  const sync = useSyncState();
  const d = dash.data;

  // Begin with a topic they have not spoken about lately; another tap offers another question.
  const [skip, setSkip] = useState(0);
  const offer = useMemo(() => {
    const lately = new Set(d?.recentSessions.map((s) => s.subjectKey));
    const fresh = TOPICS.filter((t) => !lately.has(t.key));
    const pool = fresh.length ? fresh : TOPICS;
    const day = new Date().getDate();
    const topic = pool[(day + skip) % pool.length]!;
    return { topic, question: topic.questions[(day + skip) % topic.questions.length]! };
  }, [d?.recentSessions, skip]);
  // Until it is known what they spoke about lately, the question stays open instead of changing under their eyes.
  const known = !dash.isPending && (!providers.isPending || !online);
  const partner = online && providers.data?.available.llm.length !== 0;
  const begin = () => (partner ? router.push(`/talk?mode=CONVERSATION&subject=${offer.topic.key}&prompt=${encodeURIComponent(offer.question)}`) : router.push('/solo?mode=THINK&subject=think-aloud'));

  return (
    <Screen
      onRefresh={() => void dash.refetch()}
      refreshing={dash.isRefetching}
      hero={<Hero d={d} name={profile.displayName === 'there' ? '' : `, ${profile.displayName}`} goal={d?.today.goalMinutes ?? profile.dailyMinutes} question={!known ? '' : partner ? offer.question : 'Think aloud for one minute.'} topic={known && partner ? offer.topic.title : null} another={() => setSkip((n) => n + 1)} begin={begin} settings={() => router.push('/settings')} />}>
      {!online ? <Notice kind="warn" action={{ label: 'Try again', onPress: () => void dash.refetch() }}>Your server cannot be reached. Solo exercises still work: recordings are kept on this device and sent later.</Notice> : null}
      {sync.waiting ? <Notice action={online && !sync.syncing ? { label: 'Send now', onPress: () => void syncNow(id).then(() => dash.refetch()) } : undefined}>{`${sync.waiting} ${sync.waiting === 1 ? 'recording is' : 'recordings are'} waiting on this device${sync.syncing ? ' and being sent now.' : '.'}`}</Notice> : null}
      {online && providers.data?.available.llm.length === 0 ? <Notice action={{ label: 'AI providers', onPress: () => router.push('/providers') }}>No AI model is connected yet, so this starts a solo exercise.</Notice> : null}

      {dash.isPending ? <Loading /> : dash.error || !d ? <Failed error={dash.error} retry={() => void dash.refetch()} /> : <Training d={d} />}
      {d ? (
        <Section title="Your voice" action={{ label: 'See progress', onPress: () => router.push('/progress') }}>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Stat label="Fluency" value={d.recent.fluency} unit="of 100" />
            <Stat label="First word" value={d.recent.responseMs === null ? null : d.recent.responseMs / 1000} digits={1} unit="seconds" />
            <Stat label="Pace" value={d.recent.wordsPerMinute} unit="words/min" />
          </View>
          {d.nextTarget ? (
            <Card tone="sunken" style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
              <Icon name="target" size={26} tone="warm" />
              <View style={{ flex: 1, gap: 2 }}><T v="label" tone="inkSoft">Work on this next</T><T v="strong">{d.nextTarget}</T></View>
            </Card>
          ) : null}
        </Section>
      ) : null}
      {d?.recentSessions.length ? <Section title="Recent sessions" action={{ label: 'All sessions', onPress: () => router.push('/history') }}><SessionList sessions={d.recentSessions.slice(0, 3)} /></Section> : null}
    </Screen>
  );
}

/** The sky is the daily goal: it starts dark and is full day once the minutes are spoken. */
function Hero({ d, name, goal, question, topic, another, begin, settings }: { d?: DashboardDto; name: string; goal: number; question: string; topic: string | null; another: () => void; begin: () => void; settings: () => void }) {
  const { scheme } = useColors();
  const insets = useSafeAreaInsets();
  const { height: window } = useWindowDimensions();
  const quiet = useSharedValue(0);
  const share = d ? Math.min(1, d.today.speakingMinutes / d.today.goalMinutes) : 0;
  const light = scheme === 'dark' ? 0.02 + share * 0.38 : restingLight(0.06 + share * 0.94);
  const [ink, setInk] = useState(() => inkOnSky(light));
  const bright = ink === 'ink';
  useStatusBar(bright ? 'bright' : 'dark');
  // A long question, a small phone or large text push the horizon down, so words and sun never meet.
  const [words, setWords] = useState(0);
  const height = Math.max(590 + insets.top, Math.min(window * 0.82, 760) + insets.top, words + SUN_SIZE / 2 + 26 + 232);
  const horizon = height - 232;
  const streak = d?.streak.current ?? 0;

  return (
    <OnSky bright={bright}>
      <View style={{ height, overflow: 'hidden' }}>
        <Sky light={light} horizon={horizon} sunSize={72} onInk={setInk} />
        <View style={{ flex: 1, alignSelf: 'center', width: '100%', maxWidth: CONTENT_WIDTH + 40, paddingTop: insets.top + 12, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T v="strong" accessibilityRole="header" style={{ flex: 1 }}>{greeting(new Date().getHours())}{name}</T>
            {streak ? (
              <Pop delay={350}><Glass bright={bright}><Icon name="fire" solid size={17} color={bright ? '#8F2D0C' : YOU[1]} /><T v="label" accessibilityLabel={`${streak} days in a row`}>{streak} {streak === 1 ? 'day' : 'days'}</T></Glass></Pop>
            ) : null}
            <IconButton filled icon="gear-six" label="Settings" onPress={settings} />
          </View>
          <View onLayout={(e) => setWords(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}>
          <Rise key={question} from={24} style={{ paddingTop: 22, gap: 12 }}>
            <T v="display">{question}</T>
            {topic ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <T tone="inkSoft">{topic}</T>
                <IconButton icon="shuffle" size={19} label="Suggest another topic" onPress={another} />
              </View>
            ) : null}
          </Rise>
          </View>
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, top: horizon - SUN_SIZE / 2, alignItems: 'center' }}>
          <Sun testID="start-speaking" mode="idle" level={quiet} size={SUN_SIZE} label="Start speaking" hint={topic ? `Talk about ${topic}` : 'Think aloud for a minute'} onPress={begin} />
        </View>
        {/* The water stays dark enough for white text at every hour. */}
        <OnSky>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 54, alignItems: 'center', gap: 14, paddingHorizontal: 32 }}>
            <T v="heading">Tap and answer aloud</T>
            <View style={{ width: '100%', maxWidth: 300, gap: 8 }}>
              <Meter value={share} label="Daily speaking goal" color={YOU[1]} track="rgba(255,255,255,0.22)" height={6} />
              <T v="label" style={{ textAlign: 'center' }}>{share >= 1 ? `${minutes(d!.today.speakingMinutes)} minutes spoken. Goal reached.` : `${minutes(d?.today.speakingMinutes ?? 0)} of ${goal} minutes spoken today`}</T>
            </View>
          </View>
        </OnSky>
      </View>
    </OnSky>
  );
}
const Glass = ({ children, bright }: { children: React.ReactNode; bright: boolean }) => <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 13, borderRadius: 19, backgroundColor: bright ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.13)' }}>{children}</View>;

/** Today's lesson as a short path: done, next, later. */
function Training({ d }: { d: DashboardDto }) {
  const router = useRouter();
  const c = useColors();
  const lesson = useLesson(d.plan.finished ? null : d.plan.day).data;
  const steps = lesson?.content.activities ?? [];
  const next = steps.find((a) => !lesson!.done[a.kind]);
  const open = () => router.push(d.plan.finished ? '/plan' : `/lesson/${d.plan.day}`);
  return (
    <PressCard label={d.plan.finished ? 'You finished all 30 days. See your plan' : `Continue today’s training. Day ${d.plan.day}: ${d.plan.title}`} onPress={open} inner={{ padding: 22, gap: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="label" tone="inkSoft">{d.plan.finished ? 'Plan complete' : `Day ${d.plan.day} of ${d.plan.totalDays}`}</T>
          <T v="title">{d.plan.finished ? 'You finished all 30 days' : d.plan.title}</T>
        </View>
        <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="arrow-right" tone="onInk" size={22} /></View>
      </View>
      {steps.length ? (
        <View style={{ gap: 10 }}>
          <View aria-hidden style={{ flexDirection: 'row', gap: 6 }}>{steps.map((a) => <View key={a.kind} style={{ flex: Math.max(2, a.minutes), height: 8, borderRadius: 4, backgroundColor: lesson!.done[a.kind] ? c.you : a === next ? c.ink : c.sunken }} />)}</View>
          <T v="small" tone="inkSoft">{next ? `Next: ${next.title}, ${next.minutes} min` : 'Everything is done for today'}</T>
        </View>
      ) : null}
    </PressCard>
  );
}

function Stat({ label, value, unit, digits = 0 }: { label: string; value: number | null; unit: string; digits?: number }) {
  const shown = useCount(value ?? 0);
  return (
    <Card style={{ flex: 1, padding: 16, gap: 2 }}>
      <View accessible accessibilityLabel={value === null ? `${label}: not measured yet` : `${label}: ${value.toFixed(digits)} ${unit}`}>
        <T v="label" tone="inkSoft" style={{ minHeight: 18 }}>{label}</T>
        <T v="number">{value === null ? '–' : shown.toFixed(digits)}</T>
        <T v="label" tone="inkFaint">{unit}</T>
      </View>
    </Card>
  );
}
