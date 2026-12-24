import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useWindowDimensions, View } from 'react-native';
import { useProviders } from '@/lib/queries';
import { css, skyAt } from '@/sky/light';
import { Notice, PressCard, Screen, Section, T } from '@/ui';
import { Motif, type MotifName } from '@/ui/Motif';
import { OnSky } from '@/ui/theme';

interface Way {
  motif: MotifName;
  title: string;
  detail: string;
  to: string;
}
const TOGETHER: Way[] = [
  { motif: 'conversation', title: 'Conversation', detail: 'Ten everyday topics with a partner who follows up', to: '/choose/CONVERSATION' },
  { motif: 'workplace', title: 'Workplace English', detail: 'Stand-ups, incidents, delays', to: '/choose/WORKPLACE' },
  { motif: 'interview', title: 'Mock interview', detail: 'HR, Java, system design', to: '/choose/INTERVIEW' },
];
const ALONE: Way[] = [
  { motif: 'think', title: 'Think in English', detail: 'Speak before you can translate', to: '/choose/THINK' },
  { motif: 'speech', title: 'Stories and speeches', detail: 'From one minute to ten', to: '/choose/SPEECH' },
  { motif: 'pronunciation', title: 'Pronunciation', detail: 'Sounds, stress and melody', to: '/pronounce' },
  { motif: 'words', title: 'Your words', detail: 'From your feedback, ready to use', to: '/words' },
];

export default function Practice() {
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const noModel = useProviders().data?.available.llm.length === 0;
  // Two tiles side by side need room for their longest word.
  const half = width / fontScale < 340 ? '100%' : '47%';
  return (
    <Screen title="How do you want to speak?">
      <Section title="With an AI partner">
        {noModel ? <Notice kind="warn" action={{ label: 'AI providers', onPress: () => router.push('/providers') }}>These need an AI model, and none is set up on your server yet. The exercises below work without one.</Notice> : null}
        <OnSky>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {TOGETHER.map((w, i) => <Night key={w.to} way={w} light={i ? 0.04 + i * 0.05 : 0.16} basis={i ? half : '100%'} big={!i} onPress={() => router.push(w.to)} />)}
          </View>
        </OnSky>
      </Section>
      <Section title="On your own">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {ALONE.map((w) => (
            <PressCard key={w.to} label={`${w.title}. ${w.detail}`} onPress={() => router.push(w.to)} style={{ flexBasis: half, flexGrow: 1 }} inner={{ minHeight: 178, justifyContent: 'space-between' }}>
              <Motif name={w.motif} width={130} height={52} />
              <Words way={w} />
            </PressCard>
          ))}
        </View>
      </Section>
    </Screen>
  );
}

const Words = ({ way, big }: { way: Way; big?: boolean }) => <View style={{ gap: 3 }}><T v={big ? 'title' : 'heading'}>{way.title}</T><T v={big ? 'body' : 'small'} tone="inkSoft">{way.detail}</T></View>;

function Night({ way, light, basis, big, onPress }: { way: Way; light: number; basis: `${number}%`; big: boolean; onPress: () => void }) {
  const s = skyAt(light);
  return (
    <PressCard label={`${way.title}. ${way.detail}`} onPress={onPress} style={{ flexBasis: basis, flexGrow: 1 }} inner={{ minHeight: big ? 214 : 190, justifyContent: 'space-between', overflow: 'hidden', backgroundColor: css(s.top) }}>
      <LinearGradient colors={[css(s.top), css(s.mid)]} style={{ position: 'absolute', inset: 0 }} />
      <Motif name={way.motif} width={big ? 220 : 136} height={big ? 88 : 56} />
      <Words way={way} big={big} />
    </PressCard>
  );
}
