import { PRONUNCIATION_ITEMS_REQUIRED, type LessonActivity, type LessonDto } from '@speakup/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useLesson, useOnline, useProviders } from '@/lib/queries';
import { Button, Card, Failed, Icon, Loading, Notice, Screen, T } from '@/ui';
import { radius, useColors } from '@/ui/theme';

const LABEL = { WARMUP: 'Warm-up', CHALLENGE: 'Speaking challenge', CONVERSATION: 'Conversation', PRONUNCIATION: 'Pronunciation' } as const;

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
  const minutes = content.activities.reduce((s, a) => s + a.minutes, 0);
  return (
    <Screen back title={content.title} subtitle={`Day ${l.day} · ${l.weekTitle} · about ${minutes} minutes`}
      footer={next ? <Button label={`${Object.values(done).some(Boolean) ? 'Continue' : 'Start'}: ${LABEL[next.kind].toLowerCase()}`} icon="play" onPress={() => router.push(linkTo(next, l.day))} /> : undefined}>
      {l.status === 'COMPLETED' ? (
        <Card style={{ alignItems: 'flex-start' }}>
          <T v="label" tone="inkSoft">Daily score</T>
          <T v="number" style={{ fontSize: 44, lineHeight: 48 }}>{l.score ?? '–'}</T>
          {l.improvementTarget ? <><T v="label" tone="inkSoft">Tomorrow</T><T v="strong">{l.improvementTarget.text}</T></> : null}
        </Card>
      ) : null}
      <T style={{ fontSize: 18, lineHeight: 27 }}>{content.coaching}</T>
      {l.carriedTarget ? <Notice>{`From last time: ${l.carriedTarget}`}</Notice> : null}
      {content.adaptations.length ? <Notice>{`Adjusted for you. ${content.adaptations.join(' ')}`}</Notice> : null}
      <View style={{ gap: 10 }}>
        {content.activities.map((a) => (
          <Activity key={a.id} a={a} done={done[a.kind]} next={a === next}
            note={a.kind === 'PRONUNCIATION' && !done[a.kind] ? `${Math.min(l.pronunciationCount, PRONUNCIATION_ITEMS_REQUIRED)} of ${PRONUNCIATION_ITEMS_REQUIRED} phrases` : a.kind === 'CONVERSATION' && !online ? 'Needs a connection' : a.kind === 'CONVERSATION' && noModel ? 'Needs an AI model on the server' : undefined}
            onPress={() => router.push(linkTo(a, l.day))} onFeedback={l.sessionIds[a.kind] ? () => router.push(`/session/${l.sessionIds[a.kind]}`) : undefined} />
        ))}
      </View>
    </Screen>
  );
}

function Activity({ a, done, next, note, onPress, onFeedback }: { a: LessonActivity; done: boolean; next: boolean; note?: string; onPress: () => void; onFeedback?: () => void }) {
  const c = useColors();
  const scene = a.title.startsWith('SCENE:');
  return (
    <View style={{ borderRadius: radius.l, borderWidth: next ? 2 : 1, borderColor: next ? c.ink : c.line, backgroundColor: c.surface, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`${LABEL[a.kind]}, ${done ? 'done' : 'not done'}. ${scene ? 'Describe a picture' : a.title}`} onPress={onPress} style={({ pressed }) => ({ flexDirection: 'row', gap: 14, padding: 18, alignItems: 'center', backgroundColor: pressed ? c.sunken : undefined })}>
        <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? c.goodSoft : c.sunken }}>
          <Icon name={done ? 'check' : a.kind === 'PRONUNCIATION' ? 'volume-2' : a.kind === 'CONVERSATION' ? 'message-circle' : 'mic'} size={15} tone={done ? 'good' : 'inkSoft'} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T v="label" tone="inkFaint">{`${LABEL[a.kind]} · ${a.minutes} min`}</T>
          <T v="strong">{scene ? 'Describe a picture' : a.title}</T>
          <T v="small" tone="inkSoft">{note ?? a.detail}</T>
        </View>
        <Icon name="chevron-right" size={18} tone="inkFaint" />
      </Pressable>
      {onFeedback ? <Button kind="quiet" label="See feedback" onPress={onFeedback} style={{ alignSelf: 'flex-start', marginLeft: 48, marginTop: -14, minHeight: 44 }} /> : null}
    </View>
  );
}
