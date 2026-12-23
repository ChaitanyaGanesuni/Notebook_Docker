import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Switch } from 'react-native';
import { LEVELS } from '../start';
import { SayButton } from '@/features/AudioButton';
import { messageOf } from '@/lib/api';
import { useProviders } from '@/lib/queries';
import { useMe, useSession } from '@/lib/session';
import { updateSettings, useSettings } from '@/lib/settings';
import { Button, Card, Choices, Field, List, Notice, Row, Screen, Section, T, useAsk } from '@/ui';

const listOf = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean).slice(0, 20);

export default function Settings() {
  const router = useRouter();
  const me = useMe();
  const { updateProfile, signOut, serverUrl } = useSession();
  const s = useSettings();
  const ask = useAsk();
  const hasServerVoice = !!useProviders().data?.available.tts.length;
  const p = me.profile;
  const [error, setError] = useState<string>();
  const save = async (patch: Parameters<typeof updateProfile>[0]) => {
    setError(undefined);
    await updateProfile(patch).catch((err) => setError(messageOf(err)));
  };
  const leave = async () => {
    if ((await ask({ title: 'Sign out?', body: 'Your history stays on the server. Recordings still waiting on this device are sent the next time you sign in.', actions: [{ label: 'Sign out', kind: 'primary', value: 'yes' }, { label: 'Cancel', kind: 'quiet', value: 'no' }] })) === 'yes') await signOut();
  };

  return (
    <Screen title="Settings">
      {error ? <Notice kind="bad">{error}</Notice> : null}
      <Section title="Practice">
        <Card>
          <T v="label" tone="inkSoft">Conversation level</T>
          <Choices label="Conversation level" options={LEVELS} value={p.difficulty} onChange={(difficulty) => void save({ difficulty })} />
          <T v="label" tone="inkSoft">Daily goal</T>
          <Choices label="Daily goal" options={[{ value: 20, label: '20 min' }, { value: 25, label: '25 min' }, { value: 30, label: '30 min' }]} value={p.dailyMinutes} onChange={(dailyMinutes) => void save({ dailyMinutes })} />
        </Card>
        <List><Row title="Adjust the level for me" detail="Moves up or down after three sessions that agree" right={<Switch accessibilityLabel="Adjust the level for me" value={p.autoDifficulty} onValueChange={(autoDifficulty) => void save({ autoDifficulty })} />} last /></List>
      </Section>

      <AboutYou save={save} />

      <Section title="Microphone">
        <List>
          <Row title="Listen automatically" detail="The microphone opens when your partner stops speaking" right={<Switch accessibilityLabel="Listen automatically" value={s.autoListen} onValueChange={(autoListen) => updateSettings({ autoListen })} />} />
          <Row title="Live captions" detail={Platform.OS === 'web' ? 'Uses your browser’s speech service, which may send sound to its maker' : 'Uses your phone’s speech service, which may send sound to its maker'} right={<Switch accessibilityLabel="Live captions" value={s.captions} onValueChange={(captions) => updateSettings({ captions })} />} last />
        </List>
        <Card>
          <T v="label" tone="inkSoft">Send my answer</T>
          <Choices label="Send my answer" options={[{ value: 0, label: 'When I tap' }, { value: 3, label: 'After 3 s quiet' }, { value: 5, label: 'After 5 s quiet' }]} value={s.silenceSeconds} onChange={(silenceSeconds) => updateSettings({ silenceSeconds })} />
          <T v="small" tone="inkFaint">Tapping gives you time to think without being cut off.</T>
        </Card>
      </Section>

      <Section title="Your partner’s voice">
        <Card>
          <Choices label="Voice" options={[{ value: 'auto', label: 'Best available' }, { value: 'server', label: 'Server' }, { value: 'device', label: Platform.OS === 'web' ? 'Browser' : 'Phone' }]} value={s.voice} onChange={(voice) => updateSettings({ voice })} />
          {s.voice === 'server' && !hasServerVoice ? <T v="small" tone="warn">Your server has no voice set up, so this device speaks instead.</T> : null}
          <T v="label" tone="inkSoft">Speed of the {Platform.OS === 'web' ? 'browser' : 'phone'} voice</T>
          <Choices label="Voice speed" options={[{ value: 0.8, label: 'Slower' }, { value: 1, label: 'Normal' }, { value: 1.15, label: 'Faster' }]} value={s.voiceRate} onChange={(voiceRate) => updateSettings({ voiceRate })} />
          <SayButton text="Hi! How did your day go?" label="Try the voice" />
        </Card>
      </Section>

      <Section title="Appearance">
        <Card><Choices label="Theme" options={[{ value: 'system', label: 'Same as device' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} value={s.theme} onChange={(theme) => updateSettings({ theme })} /></Card>
      </Section>

      <Section title="More">
        <List>
          <Row icon="cpu" title="AI providers" detail="Which services listen, think and speak" onPress={() => router.push('/providers')} />
          <Row icon="shield" title="Privacy and your data" detail="What is kept, export, delete" onPress={() => router.push('/privacy')} />
          <Row icon="log-out" title="Sign out" detail={`Server: ${serverUrl.replace(/^https?:\/\//, '')}`} onPress={() => void leave()} chevron={false} last />
        </List>
      </Section>
    </Screen>
  );
}

function AboutYou({ save }: { save: (p: { displayName: string; occupation: string; techStack: string[] }) => Promise<void> }) {
  const { profile: p } = useMe();
  const start = { name: p.displayName === 'there' ? '' : p.displayName, occupation: p.occupation, tech: p.techStack.join(', ') };
  const [form, setForm] = useState(start);
  const [busy, setBusy] = useState(false);
  const changed = form.name !== start.name || form.occupation !== start.occupation || form.tech !== start.tech;
  return (
    <Section title="About you">
      <Card>
        <Field label="Name" value={form.name} onChangeText={(name) => setForm({ ...form, name })} />
        <Field label="Work" value={form.occupation} onChangeText={(occupation) => setForm({ ...form, occupation })} />
        <Field label="Technologies, separated by commas" value={form.tech} onChangeText={(tech) => setForm({ ...form, tech })} multiline hint="Used for interview questions and workplace scenes." />
        {changed ? <Button label="Save" busy={busy} disabled={!form.occupation.trim()} onPress={() => { setBusy(true); void save({ displayName: form.name.trim() || 'there', occupation: form.occupation.trim(), techStack: listOf(form.tech) }).finally(() => setBusy(false)); }} /> : null}
      </Card>
    </Section>
  );
}
