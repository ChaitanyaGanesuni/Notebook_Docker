import { PRONUNCIATION_ITEMS_REQUIRED, type LessonActivity, type LessonDto } from '@speakup/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLesson, useOnline, useProviders } from '@/lib/queries';
import { Sky } from '@/sky/Sky';
import { Button, Card, Failed, Icon, IconButton, Loading, Notice, Screen, T, useGoBack, type IconName } from '@/ui';
import { Pop, Press, Rise, useCount } from '@/ui/motion';
import { useStatusBar } from '@/ui/statusBar';
import { CONTENT_WIDTH, ON_SUN, OnSky, radius, useColors, YOU } from '@/ui/theme';

const LABEL = { WARMUP: 'Warm-up', CHALLENGE: 'Speaking challenge', CONVERSATION: 'Conversation', PRONUNCIATION: 'Pronunciation' } as const;
const ICON: Record<LessonActivity['kind'], IconName> = { WARMUP: 'lightning', CHALLENGE: 'microphone-stage', CONVERSATION: 'chat-circle-dots', PRONUNCIATION: 'speaker-high' };

const linkTo = (a: LessonActivity, day: number) => {
  const tail = `&day=${day}&activity=${a.kind}`;
  if (a.kind === 'PRONUNCIATION') return `/pronounce/${a.subjectKey}?day=${day}`;
  if (a.kind === 'CONVERSATION') return `/talk?mode=${a.mode}&subject=${a.subjectKey}${tail}`;
  return `/solo?mode=${a.mode}&subject=${a.subjectKey}${a.prompt ? `&prompt=${encodeURIComponent(a.prompt)}` : ''}${a.seconds ? `&seconds=${a.seconds}` : ''}${tail}`;
};

export default function Lesson() {
  const { day } = useLocalSearchParams<{ day: string }>();
  const q = useLesson(Number(day));
  if (q.isPending) return <Screen back><Loading /></Screen>;
  if (!q.data) return <Screen back title={`Day ${day}`}><Failed error={q.error} retry={() => void q.refetch()} /></Screen>;
  return <Today l={q.data} />;
}

function Today({ l }: { l: LessonDto }) {
  const router = useRouter();
  const online = useOnline();
  const noModel = useProviders().data?.available.llm.length === 0;
  const { content, done } = l;
  const next = content.activities.find((a) => !done[a.kind]);
  return (
    <Screen hero={<Hero l={l} />} footer={next ? <Button label={`${Object.values(done).some(Boolean) ? 'Continue' : 'Start'}: ${LABEL[next.kind].toLowerCase()}`} icon="microphone" onPress={() => router.push(linkTo(next, l.day))} /> : undefined}>
      <T style={{ fontSize: 18.5, lineHeight: 28 }}>{content.coaching}</T>
      <View>
        {content.activities.map((a, i) => (
          <Activity key={a.id} a={a} index={i} done={done[a.kind]} next={a === next} last={i === content.activities.length - 1} trail={!!done[a.kind]}
            note={a.kind === 'PRONUNCIATION' && !done[a.kind] ? `${Math.min(l.pronunciationCount, PRONUNCIATION_ITEMS_REQUIRED)} of ${PRONUNCIATION_ITEMS_REQUIRED} phrases` : a.kind === 'CONVERSATION' && !online ? 'Needs a connection' : a.kind === 'CONVERSATION' && noModel ? 'Needs an AI model on the server' : undefined}
            onPress={() => router.push(linkTo(a, l.day))} onFeedback={l.sessionIds[a.kind] ? () => router.push(`/session/${l.sessionIds[a.kind]}`) : undefined} />
        ))}
      </View>
      {l.carriedTarget ? <Card tone="sunken" style={{ flexDirection: 'row', gap: 14 }}><Icon name="target" size={24} tone="warm" /><View style={{ flex: 1, gap: 2 }}><T v="label" tone="inkSoft">From last time</T><T v="strong">{l.carriedTarget}</T></View></Card> : null}
      {l.status === 'COMPLETED' && l.improvementTarget ? <Card tone="sunken" style={{ flexDirection: 'row', gap: 14 }}><Icon name="sun-horizon" size={24} tone="warm" /><View style={{ flex: 1, gap: 2 }}><T v="label" tone="inkSoft">Tomorrow</T><T v="strong">{l.improvementTarget.text}</T></View></Card> : null}
      {content.adaptations.length ? <Notice>{`Adjusted for you. ${content.adaptations.join(' ')}`}</Notice> : null}
    </Screen>
  );
}

/** The day rises: each finished activity brings the sun higher and the sky lighter. */
function Hero({ l }: { l: LessonDto }) {
  const insets = useSafeAreaInsets();
  const back = useGoBack();
  const { fontScale } = useWindowDimensions();
  const total = l.content.activities.length;
  const finished = l.content.activities.filter((a) => l.done[a.kind]).length;
  const minutes = l.content.activities.reduce((s, a) => s + a.minutes, 0);
  const score = useCount(l.score ?? 0);
  useStatusBar('dark');
  const height = insets.top + 210 + 90 * Math.min(1.6, fontScale);
  return (
    <OnSky>
      <View style={{ height, overflow: 'hidden' }}>
        <Sky light={0.03 + 0.17 * (finished / total)} horizon={height - 62 - 46 * (finished / total)} sunSize={46 + 34 * (finished / total)} />
        <View style={{ alignSelf: 'center', width: '100%', maxWidth: CONTENT_WIDTH + 40, paddingTop: insets.top + 10, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <IconButton filled icon="arrow-left" label="Back" onPress={back} />
            {l.status === 'COMPLETED' && l.score !== null ? <View accessible accessibilityLabel={`Daily score ${l.score}`} style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}><T v="label" tone="inkSoft">Daily score</T><T v="number">{Math.round(score)}</T></View> : null}
          </View>
          <Rise style={{ gap: 6, paddingTop: 18 }}>
            <T v="label" tone="inkSoft">{`Day ${l.day} · ${l.weekTitle} · about ${minutes} minutes`}</T>
            <T v="hero">{l.content.title}</T>
          </Rise>
        </View>
      </View>
    </OnSky>
  );
}

function Activity({ a, index, done, next, last, trail, note, onPress, onFeedback }: { a: LessonActivity; index: number; done: boolean; next: boolean; last: boolean; trail: boolean; note?: string; onPress: () => void; onFeedback?: () => void }) {
  const c = useColors();
  const scene = a.title.startsWith('SCENE:');
  return (
    <Rise index={index + 1} style={{ flexDirection: 'row', gap: 14 }}>
      <View style={{ width: 48, alignItems: 'center' }}>
        <Pop delay={200 + index * 90}>
          <View style={{ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? YOU[1] : next ? c.ink : c.sunken }}><Icon name={done ? 'check' : ICON[a.kind]} size={21} color={done ? ON_SUN : next ? c.onInk : c.inkSoft} /></View>
        </Pop>
        {last ? null : <View style={{ flex: 1, width: 3, marginVertical: 6, borderRadius: 2, backgroundColor: trail ? YOU[1] : c.line }} />}
      </View>
      <View style={{ flex: 1, paddingBottom: last ? 0 : 16 }}>
        <Press depth={0.98} accessibilityRole="button" accessibilityLabel={`${LABEL[a.kind]}, ${done ? 'done' : 'not done'}. ${scene ? 'Describe a picture' : a.title}`} onPress={onPress}
          inner={[{ borderRadius: radius.l, padding: 18, gap: 3, backgroundColor: c.surface }, next ? { boxShadow: `0 16px 40px ${c.shadow}`, borderWidth: 2, borderColor: c.ink } : { borderWidth: 2, borderColor: 'transparent' }]}>
          <T v="label" tone="inkFaint">{`${LABEL[a.kind]} · ${a.minutes} min`}</T>
          <T v="heading">{scene ? 'Describe a picture' : a.title}</T>
          <T v="small" tone="inkSoft">{note ?? a.detail}</T>
        </Press>
        {onFeedback ? <Button small kind="quiet" icon="waveform" label="See feedback" onPress={onFeedback} style={{ alignSelf: 'flex-start', marginTop: 2 }} /> : null}
      </View>
    </Rise>
  );
}
