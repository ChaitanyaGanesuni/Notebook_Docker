import { PRONUNCIATION_SETS } from '@speakup/shared';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { usePronunciationFocus } from '@/lib/queries';
import { Button, Card, Field, List, Notice, Row, Screen, Section, T } from '@/ui';
import { Banner } from '@/ui/Banner';

const GROUPS = [{ title: 'Sounds', kinds: ['SOUND'] }, { title: 'Words', kinds: ['WORDS'] }, { title: 'Stress and melody', kinds: ['STRESS', 'INTONATION'] }] as const;

export default function Pronounce() {
  const router = useRouter();
  const focus = usePronunciationFocus().data;
  const [text, setText] = useState('');
  const practise = (t: string) => router.push(`/pronounce/custom?text=${encodeURIComponent(t.trim())}`);
  return (
    <Screen hero={<Banner back motif="pronunciation" title="Pronunciation" subtitle="Listen, say it, then compare the two." />}>
      {focus?.words.length ? (
        <Section title="Words you missed lately">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{focus.words.map((w) => <Button key={w} kind="secondary" label={w} small onPress={() => practise(w)} />)}</View>
        </Section>
      ) : null}
      {GROUPS.map((g) => {
        const sets = PRONUNCIATION_SETS.filter((s) => (g.kinds as readonly string[]).includes(s.kind));
        return <Section key={g.title} title={g.title}><List>{sets.map((s, i) => <Row key={s.key} title={s.label} detail={s.why} onPress={() => router.push(`/pronounce/${s.key}`)} last={i === sets.length - 1} />)}</List></Section>;
      })}
      <Section title="Your own words">
        <Card>
          <Field label="Word or sentence" value={text} onChangeText={setText} maxLength={200} placeholder="A name, a product, a sentence for tomorrow" />
          <Button label="Practise this" disabled={!text.trim()} onPress={() => practise(text)} />
        </Card>
      </Section>
      {focus ? <Notice>{focus.assessor ? `Sounds are scored by ${focus.assessor}.` : 'Without a pronunciation service, SpeakUp checks whether each word was recognised, not how each sound was made. Use your ear for the fine details: that is what the comparison is for.'}</Notice> : null}
      <T v="small" tone="inkFaint">The aim is to be understood easily, not to lose your accent.</T>
    </Screen>
  );
}
