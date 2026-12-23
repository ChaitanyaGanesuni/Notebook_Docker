import { INTERVIEWS, responseWindow, SPEECH_EXERCISES, THINK_EXERCISES, TOPICS, WORKPLACE_SCENARIOS, type SessionMode } from '@speakup/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LEVELS } from '../start';
import { MODE_ICON } from '@/features/SessionList';
import { useMe, useSession } from '@/lib/session';
import { Choices, List, Row, Screen, Section, T } from '@/ui';

interface Choice {
  key: string;
  title: string;
  detail: string;
}
const PAGES: Record<SessionMode, { title: string; subtitle: string; choices: Choice[] }> = {
  CONVERSATION: { title: 'Conversation', subtitle: 'Your partner is Sam, an AI. Nobody corrects you while you talk; feedback comes at the end.', choices: TOPICS.map((t) => ({ key: t.key, title: t.title, detail: t.blurb })) },
  WORKPLACE: { title: 'Workplace English', subtitle: 'The AI plays a colleague and reacts the way a real one would.', choices: WORKPLACE_SCENARIOS.map((s) => ({ key: s.key, title: s.title, detail: `${s.partner}. ${s.goal}` })) },
  INTERVIEW: { title: 'Mock interview', subtitle: 'One question at a time, with follow-ups. The report keeps how you spoke apart from what you know.', choices: INTERVIEWS.map((i) => ({ key: i.key, title: i.title, detail: i.blurb })) },
  THINK: { title: 'Think in English', subtitle: 'A prompt appears and the clock starts. Begin with any sentence.', choices: THINK_EXERCISES.map((e) => ({ key: e.key, title: e.title, detail: e.blurb })) },
  SPEECH: { title: 'Stories and speeches', subtitle: 'Each level is longer than the last. Move up when one feels comfortable.', choices: SPEECH_EXERCISES.map((e) => ({ key: e.key, title: e.title, detail: e.blurb })) },
};

export default function Choose() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode: SessionMode }>();
  const { profile } = useMe();
  const { updateProfile } = useSession();
  const page = PAGES[mode] ?? PAGES.CONVERSATION;
  const solo = mode === 'THINK' || mode === 'SPEECH';
  return (
    <Screen back title={page.title} subtitle={page.subtitle}>
      {mode === 'THINK' ? <T v="small" tone="inkSoft">{`Your time to begin is ${responseWindow(profile.responseLevel) / 1000} seconds. It gets shorter as you start faster.`}</T> : null}
      {!solo ? (
        <Section title="Level">
          <Choices label="Level" options={LEVELS} value={profile.difficulty} onChange={(difficulty) => void updateProfile({ difficulty }).catch(() => undefined)} />
          {profile.autoDifficulty ? <T v="small" tone="inkFaint">This also moves by itself, based on your last three conversations.</T> : null}
        </Section>
      ) : null}
      <List>
        {page.choices.map((x, i) => <Row key={x.key} icon={MODE_ICON[mode]} title={x.title} detail={x.detail} last={i === page.choices.length - 1} onPress={() => router.push(`/${solo ? 'solo' : 'talk'}?mode=${mode}&subject=${x.key}`)} />)}
      </List>
    </Screen>
  );
}
