import type { Difficulty } from '@speakup/shared';
import { useEffect, useState, type ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WhoProcesses } from '@/features/processing';
import { messageOf } from '@/lib/api';
import { useProviders } from '@/lib/queries';
import { useMe, useSession } from '@/lib/session';
import { updateSettings, useSettings } from '@/lib/settings';
import { Sky } from '@/sky/Sky';
import { Button, Card, Choices, Field, List, Notice, Row, Screen, Section, T, Toggle } from '@/ui';
import { Banner } from '@/ui/Banner';
import { SOFT } from '@/ui/motion';
import { useStatusBar } from '@/ui/statusBar';
import { Sun } from '@/ui/Sun';
import { CONTENT_WIDTH, OnSky, ROOM } from '@/ui/theme';

export const LEVELS: { value: Difficulty; label: string }[] = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ADVANCED', label: 'Advanced' },
];

export default function Start() {
  const [begun, setBegun] = useState(false);
  return begun ? <Consent /> : <Opening onBegin={() => setBegun(true)} />;
}

const PROMISE = ['Stop translating.', 'Start thinking.', 'Speak with confidence.'];
const SUN_SIZE = 116;
/** The first thing anyone sees: each line brings more light, and the sun is what they tap. */
function Opening({ onBegin }: { onBegin: () => void }) {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const still = useReducedMotion();
  const level = useSharedValue(0);
  const [lit, setLit] = useState(still ? PROMISE.length : 0);
  useStatusBar('dark');
  useEffect(() => {
    if (lit >= PROMISE.length) return;
    const t = setTimeout(() => setLit(lit + 1), lit ? 1100 : 500);
    return () => clearTimeout(t);
  }, [lit]);
  const horizon = height - insets.bottom - 176;
  return (
    <OnSky>
      <View style={{ flex: 1, backgroundColor: ROOM.bg }}>
        <Sky light={0.02 + 0.14 * lit} horizon={horizon} sunSize={74} />
        <View style={{ flex: 1, alignSelf: 'center', width: '100%', maxWidth: CONTENT_WIDTH, paddingHorizontal: 24, paddingTop: insets.top + Math.max(32, height * 0.11), gap: 4 }}>
          {PROMISE.map((line, i) => <Lit key={line} on={i < lit}><T v="display" style={{ fontSize: 46, lineHeight: 51 }}>{line}</T></Lit>)}
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, top: horizon - SUN_SIZE / 2, alignItems: 'center', gap: 20 }}>
          <Sun testID="begin" mode="idle" level={level} icon="arrow-right" size={SUN_SIZE} label="Begin" onPress={onBegin} />
          <T v="strong">Tap the sun to begin</T>
        </View>
      </View>
    </OnSky>
  );
}
function Lit({ on, children }: { on: boolean; children: ReactNode }) {
  const still = useReducedMotion();
  const at = useSharedValue(on ? 1 : 0);
  useEffect(() => at.set(still ? (on ? 1 : 0) : withTiming(on ? 1 : 0, { duration: 900, easing: SOFT })), [at, on, still]);
  const look = useAnimatedStyle(() => ({ opacity: 0.16 + 0.84 * at.get(), transform: [{ translateX: (1 - at.get()) * -6 }] }));
  return <Animated.View style={look}>{children}</Animated.View>;
}

/** Shown once, before anything is recorded. */
function Consent() {
  const me = useMe();
  const { updateProfile } = useSession();
  const { captions } = useSettings();
  const providers = useProviders();
  const [name, setName] = useState(me.profile.displayName === 'there' ? '' : me.profile.displayName);
  const [difficulty, setDifficulty] = useState(me.profile.difficulty);
  const [minutes, setMinutes] = useState(me.profile.dailyMinutes);
  const [keep, setKeep] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const agree = async () => {
    setBusy(true);
    try {
      await updateProfile({ ...(name.trim() ? { displayName: name.trim() } : {}), difficulty, dailyMinutes: minutes, storeAudio: keep, consent: true });
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  };
  return (
    <Screen hero={<Banner motif="conversation" title="Before you speak" subtitle="Three quick choices, then what happens to your voice." />}
      footer={<View style={{ gap: 10 }}>{error ? <Notice kind="bad">{error}</Notice> : null}<Button testID="agree" label="Agree and start" onPress={() => void agree()} busy={busy} /></View>}>
      <Card>
        <Field label="What should your partner call you?" value={name} onChangeText={setName} placeholder="Your first name" autoComplete="given-name" />
        <T v="label" tone="inkSoft">How is conversation for you today?</T>
        <Choices label="Level" options={LEVELS} value={difficulty} onChange={setDifficulty} />
        <T v="label" tone="inkSoft">Time per day</T>
        <Choices label="Time per day" options={[{ value: 20, label: '20 minutes' }, { value: 25, label: '25 minutes' }, { value: 30, label: '30 minutes' }]} value={minutes} onChange={setMinutes} />
      </Card>
      <Section title="What happens to your voice">
        <T tone="inkSoft">The microphone is on only while its button is lit. This is where your voice and words go with this server’s settings:</T>
        <WhoProcesses providers={providers.data} />
        <List>
          <Row title="Show live captions" detail="Words appear while you speak" right={<Toggle label="Show live captions" value={captions} onChange={(v) => updateSettings({ captions: v })} />} />
          <Row title="Keep my recordings" detail={keep ? `Stored on your server for ${me.profile.audioRetentionDays} days, so you can listen again` : 'Off: recordings are deleted as soon as they are processed'} right={<Toggle label="Keep my recordings" value={keep} onChange={setKeep} />} last />
        </List>
        <T v="small" tone="inkFaint">Transcripts and scores are kept so you can see your progress. You can delete any of it at any time in Settings, under Privacy.</T>
      </Section>
    </Screen>
  );
}
