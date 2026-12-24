import type { VocabularyDto } from '@speakup/shared';
import { useState } from 'react';
import { View } from 'react-native';
import { SayButton } from '@/features/AudioButton';
import { api, messageOf } from '@/lib/api';
import { useRefreshAll, useVocabulary } from '@/lib/queries';
import { Button, Card, Choices, Failed, Field, IconButton, Loading, Notice, Screen, T } from '@/ui';
import { Banner } from '@/ui/Banner';

const STATUS = [{ value: 'NEW', label: 'New' }, { value: 'LEARNING', label: 'Learning' }, { value: 'KNOWN', label: 'Known' }] as const;

export default function Words() {
  const q = useVocabulary();
  const refresh = useRefreshAll();
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ term: '', meaning: '', example: '' });
  const [error, setError] = useState<string>();
  const act = async (job: () => Promise<unknown>) => {
    setError(undefined);
    try {
      await job();
      await refresh();
      return true;
    } catch (err) {
      setError(messageOf(err));
      return false;
    }
  };
  const add = async () => {
    if (await act(() => api.json('POST', '/vocabulary', form))) {
      setForm({ term: '', meaning: '', example: '' });
      setAdding(false);
    }
  };
  return (
    <Screen hero={<Banner back motif="words" title="Your words" subtitle="Collected from your feedback. Your partner tries to bring them into conversations." right={<IconButton filled icon={adding ? 'x' : 'plus'} label={adding ? 'Cancel' : 'Add a word'} onPress={() => setAdding(!adding)} />} />}>
      {error ? <Notice kind="bad">{error}</Notice> : null}
      {adding ? (
        <Card>
          <Field label="Word or phrase" value={form.term} onChangeText={(term) => setForm({ ...form, term })} autoFocus autoCapitalize="none" />
          <Field label="Meaning" value={form.meaning} onChangeText={(meaning) => setForm({ ...form, meaning })} />
          <Field label="Example sentence (optional)" value={form.example} onChangeText={(example) => setForm({ ...form, example })} />
          <Button label="Add" onPress={() => void add()} disabled={!form.term.trim() || !form.meaning.trim()} />
        </Card>
      ) : null}
      {q.isPending ? <Loading /> : !q.data ? <Failed error={q.error} retry={() => void q.refetch()} /> : q.data.length ? q.data.map((w) => <Word key={w.id} w={w} act={act} />) : <Notice>No words yet. They are added after conversations, or you can add your own.</Notice>}
    </Screen>
  );
}

function Word({ w, act }: { w: VocabularyDto; act: (job: () => Promise<unknown>) => Promise<boolean> }) {
  return (
    <Card>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <View style={{ flex: 1, gap: 4 }}>
          <T v="heading">{w.term}</T>
          <T v="small" tone="inkSoft">{w.meaning}</T>
          {w.example ? <T v="small">“{w.example}”</T> : null}
          <T v="label" tone="inkFaint">{w.timesUsed ? `You have used it ${w.timesUsed} ${w.timesUsed === 1 ? 'time' : 'times'} while speaking` : 'Not used yet while speaking'}</T>
        </View>
        <SayButton text={w.example ? `${w.term}. ${w.example}` : w.term} />
        <IconButton icon="trash" size={19} tone="inkSoft" label={`Remove ${w.term}`} onPress={() => void act(() => api.json('DELETE', `/vocabulary/${w.id}`))} />
      </View>
      <Choices label={`Status of ${w.term}`} options={STATUS} value={w.status} onChange={(status) => void act(() => api.json('PATCH', `/vocabulary/${w.id}`, { status }))} />
    </Card>
  );
}
