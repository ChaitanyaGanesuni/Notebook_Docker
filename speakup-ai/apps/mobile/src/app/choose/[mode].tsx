import { INTERVIEWS, responseWindow, SPEECH_EXERCISES, THINK_EXERCISES, TOPICS, WORKPLACE_SCENARIOS, type SessionMode, type SoloExercise } from '@speakup/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { LEVELS } from '../start';
import { useMe, useSession } from '@/lib/session';
import { Button, Choices, List, Row, Screen, Section, T } from '@/ui';
import { Banner } from '@/ui/Banner';
import type { MotifName } from '@/ui/Motif';
import { PARTNER, useColors } from '@/ui/theme';

const PAGES: Record<SessionMode, { title: string; subtitle: string; list: string; motif: MotifName }> = {
  CONVERSATION: { title: 'Conversation', subtitle: 'Your partner is Sam, an AI. Nobody corrects you while you talk; feedback comes at the end.', list: 'Pick a question', motif: 'conversation' },
  WORKPLACE: { title: 'Workplace English', subtitle: 'The AI plays a colleague and reacts the way a real one would.', list: 'Pick a situation', motif: 'workplace' },
  INTERVIEW: { title: 'Mock interview', subtitle: 'One question at a time, with follow-ups. The report keeps how you spoke apart from what you know.', list: 'Pick an interview', motif: 'interview' },
  THINK: { title: 'Think in English', subtitle: 'A prompt appears and the clock starts. Begin with any sentence.', list: 'Pick an exercise', motif: 'think' },
  SPEECH: { title: 'Stories and speeches', subtitle: 'Each level is longer than the last. Move up when one feels comfortable.', list: 'Pick a length', motif: 'speech' },
};

export default function Choose() {
  const { mode } = useLocalSearchParams<{ mode: SessionMode }>();
  const { profile } = useMe();
  const { updateProfile } = useSession();
  const page = PAGES[mode] ?? PAGES.CONVERSATION;
  const solo = mode === 'THINK' || mode === 'SPEECH';
  // Every visit asks something else; the button turns to the next question of each topic.
  const [turn, setTurn] = useState(() => Math.floor(Math.random() * 3));
  return (
    <Screen hero={<Banner back motif={page.motif} title={page.title} subtitle={page.subtitle} />}>
      {mode === 'THINK' ? <T tone="inkSoft">{`Your time to begin is ${responseWindow(profile.responseLevel) / 1000} seconds. It gets shorter as you start faster.`}</T> : null}
      {!solo ? (
        <Section title="Level">
          <Choices label="Level" options={LEVELS} value={profile.difficulty} onChange={(difficulty) => void updateProfile({ difficulty }).catch(() => undefined)} />
          {profile.autoDifficulty ? <T v="small" tone="inkFaint">This also moves by itself, based on your last three conversations.</T> : null}
        </Section>
      ) : null}
      <Section title={page.list}>
        <Items mode={mode} turn={turn} />
        {mode === 'CONVERSATION' ? <Button kind="secondary" icon="shuffle" label="Other questions" onPress={() => setTurn(turn + 1)} /> : null}
      </Section>
    </Screen>
  );
}

function Items({ mode, turn }: { mode: SessionMode; turn: number }) {
  const router = useRouter();
  const go = (path: 'talk' | 'solo', key: string, prompt?: string) => router.push(`/${path}?mode=${mode}&subject=${key}${prompt ? `&prompt=${encodeURIComponent(prompt)}` : ''}`);
  if (mode === 'WORKPLACE') return <List>{WORKPLACE_SCENARIOS.map((s, i, all) => <Row key={s.key} left={<Face name={s.partner} />} title={s.title} detail={`With ${s.partner}`} last={i === all.length - 1} onPress={() => go('talk', s.key)} />)}</List>;
  if (mode === 'INTERVIEW') return <List>{INTERVIEWS.map((x, i, all) => <Row key={x.key} title={x.title} detail={x.blurb} last={i === all.length - 1} onPress={() => go('talk', x.key)} />)}</List>;
  if (mode === 'THINK' || mode === 'SPEECH') return <List>{(mode === 'THINK' ? THINK_EXERCISES : SPEECH_EXERCISES).map((e: SoloExercise, i, all) => <Row key={e.key} left={<Length seconds={e.seconds} />} title={e.title} detail={e.blurb} last={i === all.length - 1} onPress={() => go('solo', e.key)} />)}</List>;
  return (
    <List>
      {TOPICS.map((t, i, all) => {
        const question = t.questions[(turn + i) % t.questions.length]!;
        return <Row key={t.key} over={t.title} title={question} last={i === all.length - 1} onPress={() => go('talk', t.key, question)} />;
      })}
    </List>
  );
}

/** Who they will talk to, in the colours of the partner's voice. */
function Face({ name }: { name: string }) {
  return (
    <Disc>
      <LinearGradient colors={[PARTNER[1], PARTNER[0]]} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ position: 'absolute', inset: 0 }} />
      <T v="heading" style={{ color: '#04161F' }}>{name[0]}</T>
    </Disc>
  );
}

/** How long they will speak. */
function Length({ seconds }: { seconds: number }) {
  const c = useColors();
  const half = seconds % 60 === 30 && seconds > 60;
  return (
    <Disc color={c.sunken}>
      <T v="heading" style={{ lineHeight: 21 }}>{seconds < 60 ? seconds : `${Math.floor(seconds / 60)}${half ? '½' : ''}`}</T>
      <T v="label" tone="inkSoft" style={{ fontSize: 11, lineHeight: 12 }}>{seconds < 60 ? 'sec' : 'min'}</T>
    </Disc>
  );
}
const Disc = ({ color, children }: { color?: string; children: ReactNode }) => <View aria-hidden style={{ width: 48, height: 48, borderRadius: 24, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: color }}>{children}</View>;
