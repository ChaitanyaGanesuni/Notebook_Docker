import { useState } from 'react';
import { WhoProcesses } from '@/features/processing';
import { api, messageOf } from '@/lib/api';
import { useRefreshAll } from '@/lib/queries';
import { saveFile } from '@/lib/saveFile';
import { useMe, useSession } from '@/lib/session';
import { Card, Choices, List, Notice, Row, Screen, Section, T, Toggle, useAsk } from '@/ui';

const RETENTION = [{ value: 7, label: '7 days' }, { value: 30, label: '30 days' }, { value: 90, label: '90 days' }] as const;

export default function Privacy() {
  const { profile: p, isPersonal } = useMe();
  const { updateProfile, deleteAccount } = useSession();
  const refresh = useRefreshAll();
  const ask = useAsk();
  const [note, setNote] = useState<{ kind: 'good' | 'bad'; text: string } | null>(null);

  const attempt = async (job: () => Promise<string | void>) => {
    setNote(null);
    try {
      const text = await job();
      if (text) setNote({ kind: 'good', text });
    } catch (err) {
      setNote({ kind: 'bad', text: messageOf(err) });
    }
  };
  const confirm = async (title: string, body: string, label: string) => (await ask({ title, body, actions: [{ label, kind: 'danger', value: 'yes' }, { label: 'Cancel', kind: 'quiet', value: 'no' }] })) === 'yes';
  const confirmed = async (title: string, body: string, label: string, job: () => Promise<void>) => void ((await confirm(title, body, label)) && (await job()));
  const keepAudio = async (storeAudio: boolean) => {
    await attempt(async () => updateProfile({ storeAudio }));
    if (!storeAudio && (await confirm('Delete the recordings you already have?', 'New recordings will not be kept. Earlier ones stay until their time is up unless you delete them now.', 'Delete them now'))) await wipeAudio();
  };
  const wipeAudio = () => attempt(async () => {
    const { deleted } = await api.json<{ deleted: number }>('DELETE', '/privacy/audio');
    await refresh();
    return deleted ? `${deleted} ${deleted === 1 ? 'recording' : 'recordings'} deleted.` : 'There were no recordings to delete.';
  });
  const wipeTranscripts = () => attempt(async () => {
    const { deleted } = await api.json<{ deleted: number }>('DELETE', '/privacy/transcripts');
    await refresh();
    return deleted ? `Transcripts of ${deleted} ${deleted === 1 ? 'session' : 'sessions'} deleted.` : 'There were no transcripts to delete.';
  });
  const download = (format: 'json' | 'csv') => attempt(async () => void (await saveFile(`speakup-history.${format}`, format === 'csv' ? 'text/csv' : 'application/json', await api.text(`/export?format=${format}`))));

  return (
    <Screen back title="Privacy and your data">
      {note ? <Notice kind={note.kind}>{note.text}</Notice> : null}
      <Section title="Where your voice and words go">
        <WhoProcesses />
        <T v="small" tone="inkFaint">The shape drawn for each session is a row of loudness numbers kept with your scores. It cannot be played or turned back into your voice.</T>
        <T v="small" tone="inkFaint">Third-party services have their own rules for what they keep. Your keys for them stay on the server and never reach this app.</T>
      </Section>
      <Section title="Recordings">
        <List><Row title="Keep my recordings" detail={p.storeAudio ? 'Stored on your server so you can listen again' : 'Off: each recording is deleted as soon as it is processed'} right={<Toggle label="Keep my recordings" value={p.storeAudio} onChange={(v) => void keepAudio(v)} />} last /></List>
        {p.storeAudio ? <Card><T v="label" tone="inkSoft">Delete each one after</T><Choices label="Delete recordings after" options={RETENTION} value={p.audioRetentionDays as 7 | 30 | 90} onChange={(audioRetentionDays) => void attempt(async () => updateProfile({ audioRetentionDays }))} /></Card> : null}
      </Section>
      <Section title="Take your history with you">
        <List>
          <Row icon="export" title="Export everything" detail="JSON: sessions, transcripts, scores, words, plan" onPress={() => void download('json')} chevron={false} />
          <Row icon="table" title="Export sessions as a table" detail="CSV: opens in Excel or Google Sheets" onPress={() => void download('csv')} chevron={false} last />
        </List>
      </Section>
      <Section title="Delete">
        <List>
          <Row icon="microphone-slash" title="Delete all recordings" chevron={false} onPress={() => void confirmed('Delete all recordings?', 'Transcripts and scores stay.', 'Delete recordings', wipeAudio)} />
          <Row icon="file-x" title="Delete all transcripts" detail="Scores and numbers stay" chevron={false} onPress={() => void confirmed('Delete all transcripts?', 'Everything you said is removed, with its quotes in the feedback, your pronunciation attempts and any unfinished conversation. Scores and numbers stay.', 'Delete transcripts', wipeTranscripts)} />
          <Row icon="trash" title={isPersonal ? 'Delete everything' : 'Delete my account'} titleTone="bad" detail="Profile, plan, sessions, recordings and words" chevron={false} last onPress={() => void confirmed('Delete everything?', 'Your profile, plan, sessions, recordings and words are removed from the server for good. Export first if you want a copy.', 'Delete everything', () => attempt(deleteAccount))} />
        </List>
      </Section>
    </Screen>
  );
}
