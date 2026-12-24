import { findInterview, findScenario, findTopic, formatClock, subjectTitle, type ActivityKind, type SessionMode } from '@speakup/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { FinishStage } from '@/features/finish';
import { rememberFinish } from '@/features/lastFinish';
import { useBackButton } from '@/features/useBackButton';
import { useConversation, type Phase } from '@/features/useConversation';
import { useScreenOn } from '@/features/useScreenOn';
import { useRefreshAll } from '@/lib/queries';
import { css, skyAt } from '@/sky/light';
import { Sky, type Voice } from '@/sky/Sky';
import { Button, Field, IconButton, Notice, T, useAsk } from '@/ui';
import { feel } from '@/ui/haptics';
import { Rise } from '@/ui/motion';
import { SpokenLine, useWordsHeard } from '@/ui/SpokenLine';
import { useStatusBar } from '@/ui/statusBar';
import { Sun, type SunMode } from '@/ui/Sun';
import { CONTENT_WIDTH, font, OnSky, ROOM } from '@/ui/theme';
import { say } from '@/voice/speaker';

const SUN: Record<Phase, SunMode> = { opening: 'busy', speaking: 'speaking', ready: 'idle', listening: 'listening', sending: 'busy', thinking: 'busy', paused: 'paused', ending: 'busy', failed: 'idle' };
const VOICE: Record<Phase, Voice> = { opening: 'waiting', speaking: 'partner', ready: 'none', listening: 'me', sending: 'waiting', thinking: 'waiting', paused: 'none', ending: 'waiting', failed: 'none' };
export const STAGE: Record<FinishStage, string> = { MEASURING: 'Measuring pauses and pace', EVALUATING: 'Reading what you said', SAVING: 'Updating your plan' };
const SUN_SIZE = 108;

const partnerOf = (mode: SessionMode, key: string) => (mode === 'WORKPLACE' ? findScenario(key)?.partner.split(',')[0] : mode === 'INTERVIEW' ? 'Interviewer' : 'Sam') ?? 'Partner';
const briefOf = (mode: SessionMode, key: string) => (mode === 'WORKPLACE' ? `${findScenario(key)?.blurb}. ${findScenario(key)?.goal}` : mode === 'INTERVIEW' ? findInterview(key)?.blurb : findTopic(key)?.blurb);

export default function Talk() {
  const p = useLocalSearchParams<{ mode: SessionMode; subject: string; prompt?: string; day?: string; activity?: ActivityKind }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const refresh = useRefreshAll();
  const ask = useAsk();
  useScreenOn();
  useStatusBar('dark');

  const partner = partnerOf(p.mode, p.subject);
  const talk = useConversation({ mode: p.mode, subjectKey: p.subject, prompt: p.prompt, lessonDay: p.day ? Number(p.day) : undefined, activity: p.activity }, (result) => {
    rememberFinish(result);
    void refresh();
    if (result.session) {
      feel.done();
      router.replace(`/session/${result.session.id}`);
    } else if (router.canGoBack()) router.back();
    else router.replace('/');
  });
  const { phase } = talk;
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  useEffect(() => {
    if (phase === 'listening') feel.turn();
  }, [phase]);

  const running = phase !== 'opening' && phase !== 'paused' && phase !== 'ending' && phase !== 'failed';
  const [seconds, setSeconds] = useState(0);
  const [spoken, setSpoken] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setSeconds((s) => s + 1);
      if (phase === 'listening') setSpoken((s) => s + 1);
    }, 1000);
    return () => clearInterval(t);
  }, [phase, running]);

  const leave = useCallback(async () => {
    if (phase === 'ending') return;
    const quit = async () => {
      await talk.abandon();
      if (router.canGoBack()) router.back();
      else router.replace('/');
    };
    if (!talk.hasSpoken) return quit();
    if (phase === 'listening' || phase === 'speaking') await talk.pause();
    const choice = await ask({ title: 'End this conversation?', body: 'You can see your feedback, or delete the conversation.', actions: [{ label: 'End and see feedback', kind: 'primary', value: 'finish' }, { label: 'Delete it', kind: 'danger', value: 'delete' }, { label: 'Keep talking', kind: 'quiet', value: 'stay' }] });
    if (choice === 'finish') await talk.end();
    else if (choice === 'delete') await quit();
  }, [ask, phase, router, talk]);
  useBackButton(useCallback(() => void leave(), [leave]));

  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const lastPartner = [...talk.messages].reverse().find((m) => m.role === 'ASSISTANT');
  // Sending before the partner's line is complete would cut it off on the server too.
  const canInterrupt = phase === 'speaking' && !talk.draft;
  const main: { label: string; status: string; press?: () => void } = {
    opening: { label: 'Connecting', status: `${partner} is joining` },
    speaking: { label: canInterrupt ? 'Answer now' : `${partner} is speaking`, status: canInterrupt ? `${partner} is speaking. Tap to answer now.` : `${partner} is speaking`, press: canInterrupt ? talk.listen : undefined },
    ready: { label: 'Start speaking', status: 'Your turn. Tap and speak.', press: talk.listen },
    listening: { label: 'Finish my answer', status: 'Listening. Tap when you have finished.', press: talk.done },
    sending: { label: 'Sending', status: 'Writing down what you said' },
    thinking: { label: 'Waiting', status: `${partner} is thinking` },
    paused: { label: 'Continue', status: 'Paused. The microphone is off.', press: talk.resume },
    ending: { label: 'Preparing feedback', status: talk.stage ? STAGE[talk.stage] : 'Preparing your feedback' },
    failed: { label: 'Try again', status: 'Something got in the way', press: talk.retry },
  }[phase];
  const canPause = phase === 'listening' || canInterrupt || phase === 'ready';
  const submit = () => {
    const t = text;
    setText('');
    setTyping(false);
    void talk.type(t);
  };

  // One line is in the light: the partner's latest. Everything before it dims.
  const heard = useWordsHeard(talk.voiced);
  const lines = [...talk.messages, ...(talk.draft ? [{ id: 'draft', role: 'ASSISTANT' as const, text: talk.draft }] : [])];
  const current = lines.findLastIndex((m) => m.role === 'ASSISTANT');
  // The room gets lighter the more they speak, but never so light that white text is hard to read.
  const light = 0.02 + 0.16 * Math.min(1, spoken / 120);
  const controls = insets.bottom + 128;
  const horizon = height - controls - SUN_SIZE / 2;
  const short = height < 640;
  const narrow = width < 360;

  return (
    <OnSky>
      <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={{ flex: 1, backgroundColor: ROOM.bg }}>
        <Sky light={light} voice={VOICE[phase]} horizon={typing ? height * 0.36 : horizon} sunSize={typing ? 34 : 62} />
        <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: 24, paddingTop: insets.top + 84, paddingBottom: typing ? 24 : short ? 40 : 120, alignItems: 'center', flexGrow: 1 }}>
          <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, gap: 18, flexGrow: 1, justifyContent: 'center' }}>
            {!lines.length && phase === 'opening' ? (
              <Rise style={{ gap: 10 }}>
                <T v="label" tone="inkSoft">{subjectTitle(p.mode, p.subject)}</T>
                <SpokenLine text={p.prompt ?? briefOf(p.mode, p.subject) ?? ''} heard={0} />
              </Rise>
            ) : null}
            {lines.map((m, i) =>
              i === current ? (
                <Rise key="now" from={26} style={{ paddingTop: i ? 12 : 0 }}><SpokenLine text={m.text} heard={phase === 'speaking' || phase === 'thinking' || phase === 'opening' ? heard : Infinity} /></Rise>
              ) : m.role === 'ASSISTANT' ? (
                <T key={m.id} tone="inkSoft" style={{ fontSize: 17, lineHeight: 25 }}>{m.text}</T>
              ) : i > current ? (
                <Rise key={m.id} from={30}><Mine text={m.text} /></Rise>
              ) : <Mine key={m.id} text={m.text} />,
            )}
            {phase === 'listening' || (phase === 'paused' && talk.captions) ? <Mine text={talk.captions || 'Listening…'} live waiting={!talk.captions} /> : null}
            {talk.silent ? <Notice>No voice could be played on this device, so read each line and tap the sun to answer. You can choose another voice in Settings.</Notice> : null}
            {talk.notice ? <Notice kind="warn">{talk.notice}</Notice> : null}
            {talk.error ? <Notice kind="bad" action={talk.error.micBlocked && Platform.OS !== 'web' ? { label: 'Open settings', onPress: () => void Linking.openSettings() } : undefined}>{talk.error.message}</Notice> : null}
          </View>
        </ScrollView>

        <LinearGradient colors={[css(skyAt(light).top), 'rgba(4, 22, 31, 0)']} locations={[0.55, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 6, paddingBottom: 26, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}>
            <IconButton filled icon="x" label="Leave" onPress={() => void leave()} disabled={phase === 'ending'} />
            <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}>
              <T v="strong" numberOfLines={1}>{partner}</T>
              <T v="label" tone="inkSoft" style={{ fontVariant: ['tabular-nums'] }} accessibilityLabel={`Conversation time ${formatClock(seconds)}`}>{formatClock(seconds)}</T>
            </View>
            <IconButton filled icon={phase === 'paused' ? 'play' : 'pause'} label={phase === 'paused' ? 'Continue' : 'Pause'} onPress={() => (phase === 'paused' ? talk.resume() : void talk.pause())} disabled={phase !== 'paused' && !canPause} />
          </View>
        </LinearGradient>

        {typing ? (
          <View style={{ alignItems: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: insets.bottom + 16 }}>
            <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, gap: 12 }}>
              <Field label="Type your answer" value={text} onChangeText={setText} multiline autoFocus style={{ minHeight: 92, textAlignVertical: 'top' }} hint="Typed answers get grammar feedback, but no fluency or pace." />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button kind="secondary" label="Speak instead" icon="microphone" onPress={() => setTyping(false)} style={{ flex: 1 }} />
                <Button label="Send" onPress={submit} disabled={!text.trim() || !(phase === 'ready' || phase === 'listening' || canInterrupt)} style={{ flex: 1 }} />
              </View>
            </View>
          </View>
        ) : (
          <View style={{ height: controls + SUN_SIZE, alignItems: 'center' }}>
            <Sun testID="orb" mode={SUN[phase]} level={talk.level} size={SUN_SIZE} icon={phase === 'failed' ? 'arrows-clockwise' : undefined} label={main.label} onPress={main.press ? () => void main.press!() : undefined} />
            <T testID="status" v="strong" accessibilityLiveRegion="polite" style={{ textAlign: 'center', marginTop: 22, paddingHorizontal: 20, fontFamily: font.medium }}>{main.status}</T>
            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 'auto', paddingBottom: insets.bottom + 14 }}>
              <Button small kind="secondary" icon={narrow ? undefined : 'keyboard'} label="Type" onPress={() => setTyping(true)} disabled={!canPause} />
              <Button small kind="secondary" icon={narrow ? undefined : 'arrow-counter-clockwise'} label="Hear again" onPress={() => void say(lastPartner!.text)} disabled={!lastPartner || phase !== 'ready'} />
              <Button testID="end" small kind="secondary" icon={narrow ? undefined : 'stop'} label="End" onPress={() => void talk.end()} disabled={phase === 'opening' || phase === 'sending' || phase === 'ending'} />
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </OnSky>
  );
}

/** The learner's words wear the light of their voice. */
function Mine({ text, live, waiting }: { text: string; live?: boolean; waiting?: boolean }) {
  return (
    <View testID={live ? 'captions' : undefined} style={{ flexDirection: 'row', gap: 14, alignSelf: 'stretch' }}>
      <View aria-hidden style={{ width: 3, borderRadius: 2, backgroundColor: '#FF7A45' }} />
      <T style={{ flex: 1, color: ROOM.mine, fontSize: live ? 20 : 17, lineHeight: live ? 29 : 25, opacity: waiting ? 0.75 : 1 }}>{text}</T>
    </View>
  );
}
