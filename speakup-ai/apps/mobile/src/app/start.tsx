import type { Difficulty } from '@speakup/shared';
import { useState } from 'react';
import { Switch, View } from 'react-native';
import { WhoProcesses } from '@/features/processing';
import { messageOf } from '@/lib/api';
import { useProviders } from '@/lib/queries';
import { useMe, useSession } from '@/lib/session';
import { updateSettings, useSettings } from '@/lib/settings';
import { Button, Card, Choices, Field, List, Notice, Row, Screen, Section, T } from '@/ui';

export const LEVELS: { value: Difficulty; label: string }[] = [
  { value: 'BEGINNER', label: 'Beginner' },
  { value: 'INTERMEDIATE', label: 'Intermediate' },
  { value: 'ADVANCED', label: 'Advanced' },
];

/** Shown once, before anything is recorded. */
export default function Start() {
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
    <Screen title="Before you speak" subtitle="Two quick choices, then what happens to your voice."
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
          <Row title="Show live captions" detail="Words appear while you speak" right={<Switch accessibilityLabel="Show live captions" value={captions} onValueChange={(v) => updateSettings({ captions: v })} />} />
          <Row title="Keep my recordings" detail={keep ? `Stored on your server for ${me.profile.audioRetentionDays} days, so you can listen again` : 'Off: recordings are deleted as soon as they are processed'} right={<Switch accessibilityLabel="Keep my recordings" value={keep} onValueChange={setKeep} />} last />
        </List>
        <T v="small" tone="inkFaint">Transcripts and scores are kept so you can see your progress. You can delete any of it at any time in Settings, under Privacy.</T>
      </Section>
    </Screen>
  );
}
