import { useRouter } from 'expo-router';
import { useProviders } from '@/lib/queries';
import { List, Notice, Row, Screen, Section, type IconName } from '@/ui';

const TOGETHER: { icon: IconName; title: string; detail: string; to: string }[] = [
  { icon: 'message-circle', title: 'Conversation', detail: 'Ten everyday topics with a partner who follows up', to: '/choose/CONVERSATION' },
  { icon: 'briefcase', title: 'Workplace English', detail: 'Stand-ups, incidents, delays, disagreement', to: '/choose/WORKPLACE' },
  { icon: 'user-check', title: 'Mock interview', detail: 'HR, Java, Spring Boot, system design and more', to: '/choose/INTERVIEW' },
];
const ALONE: typeof TOGETHER = [
  { icon: 'zap', title: 'Think in English', detail: 'Start speaking before you can translate', to: '/choose/THINK' },
  { icon: 'radio', title: 'Stories and speeches', detail: 'From one minute to ten', to: '/choose/SPEECH' },
  { icon: 'volume-2', title: 'Pronunciation', detail: 'Sounds, stress and melody, one phrase at a time', to: '/pronounce' },
  { icon: 'bookmark', title: 'Your words', detail: 'Words from your feedback, ready to use', to: '/words' },
];

export default function Practice() {
  const router = useRouter();
  const noModel = useProviders().data?.available.llm.length === 0;
  const rows = (items: typeof TOGETHER) => <List>{items.map((m, i) => <Row key={m.to} {...m} onPress={() => router.push(m.to)} last={i === items.length - 1} />)}</List>;
  return (
    <Screen title="Practice" subtitle="Choose how you want to speak.">
      <Section title="With an AI partner">
        {noModel ? <Notice kind="warn" action={{ label: 'AI providers', onPress: () => router.push('/providers') }}>These need an AI model, and none is set up on your server yet. The exercises below work without one.</Notice> : null}
        {rows(TOGETHER)}
      </Section>
      <Section title="On your own">{rows(ALONE)}</Section>
    </Screen>
  );
}
