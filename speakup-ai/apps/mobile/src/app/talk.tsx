import { findInterview, findScenario, findTopic, formatClock, subjectTitle, type ActivityKind, type SessionMode } from '@speakup/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ComponentRef } from 'react';
import { KeyboardAvoidingView, Linking, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { rememberFinish } from '@/features/lastFinish';
import { useConversation, type Phase } from '@/features/useConversation';
import type { FinishStage } from '@/features/finish';
import { useBackButton } from '@/features/useBackButton';
import { useScreenOn } from '@/features/useScreenOn';
import { useRefreshAll } from '@/lib/queries';
import { Button, Field, IconButton, Notice, T, useAsk } from '@/ui';
import { Orb, type OrbMode } from '@/ui/Orb';
import { CONTENT_WIDTH, radius, useColors } from '@/ui/theme';
import { say } from '@/voice/speaker';

const ORB: Record<Phase, OrbMode> = { opening: 'busy', speaking: 'speaking', ready: 'idle', listening: 'listening', sending: 'busy', thinking: 'busy', paused: 'paused', ending: 'busy', failed: 'idle' };
export const STAGE: Record<FinishStage, string> = { MEASURING: 'Measuring pauses and pace', EVALUATING: 'Reading what you said', SAVING: 'Updating your plan' };

const partnerOf = (mode: SessionMode, key: string) => (mode === 'WORKPLACE' ? findScenario(key)?.partner.split(',')[0] : mode === 'INTERVIEW' ? 'Interviewer' : 'Sam') ?? 'Partner';
const briefOf = (mode: SessionMode, key: string) => (mode === 'WORKPLACE' ? `${findScenario(key)?.blurb}. ${findScenario(key)?.goal}` : mode === 'INTERVIEW' ? findInterview(key)?.blurb : findTopic(key)?.blurb);

export default function Talk() {
  const p = useLocalSearchParams<{ mode: SessionMode; subject: string; day?: string; activity?: ActivityKind }>();
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const refresh = useRefreshAll();
  const ask = useAsk();
  useScreenOn();

  const partner = partnerOf(p.mode, p.subject);
  const talk = useConversation({ mode: p.mode, subjectKey: p.subject, lessonDay: p.day ? Number(p.day) : undefined, activity: p.activity }, (result) => {
    rememberFinish(result);
    void refresh();
    if (result.session) router.replace(`/session/${result.session.id}`);
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  });
  const { phase } = talk;
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');

  const running = phase !== 'opening' && phase !== 'paused' && phase !== 'ending' && phase !== 'failed';
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [running]);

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

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'web' ? undefined : 'padding'} style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 }}>
        <IconButton icon="x" label="Leave" onPress={() => void leave()} disabled={phase === 'ending'} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T v="strong" numberOfLines={1}>{subjectTitle(p.mode, p.subject)}</T>
          <T v="label" tone="inkFaint" style={{ fontVariant: ['tabular-nums'] }} accessibilityLabel={`Conversation time ${formatClock(seconds)}`}>{formatClock(seconds)}</T>
        </View>
        <IconButton icon={phase === 'paused' ? 'play' : 'pause'} label={phase === 'paused' ? 'Continue' : 'Pause'} onPress={() => (phase === 'paused' ? talk.resume() : void talk.pause())} disabled={phase !== 'paused' && !canPause} />
      </View>

      <ScrollView ref={scroll} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} style={{ flex: 1, alignSelf: 'stretch' }} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 12, alignItems: 'center', flexGrow: 1 }}>
        <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, gap: 18, flex: 1 }}>
          {briefOf(p.mode, p.subject) ? <T v="small" tone="inkSoft">{briefOf(p.mode, p.subject)}</T> : null}
          {talk.messages.map((m) => (m.role === 'ASSISTANT' ? <Line key={m.id} who={partner} text={m.text} /> : <Mine key={m.id} text={m.text} />))}
          {talk.draft ? <Line who={partner} text={talk.draft} /> : null}
          {phase === 'listening' || (phase === 'paused' && talk.captions) ? <Mine text={talk.captions || 'Listening…'} live /> : null}
          {talk.silent ? <Notice>No voice could be played on this device, so read each line and tap the microphone to answer. You can choose another voice in Settings.</Notice> : null}
          {talk.notice ? <Notice kind="warn">{talk.notice}</Notice> : null}
          {talk.error ? <Notice kind="bad" action={talk.error.micBlocked && Platform.OS !== 'web' ? { label: 'Open settings', onPress: () => void Linking.openSettings() } : undefined}>{talk.error.message}</Notice> : null}
        </View>
      </ScrollView>

      <View style={{ alignSelf: 'stretch', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface, paddingBottom: insets.bottom + 12, paddingHorizontal: 20, paddingTop: 4 }}>
        {typing ? (
          <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, gap: 10, paddingVertical: 16 }}>
            <Field label="Type your answer" value={text} onChangeText={setText} multiline autoFocus style={{ minHeight: 84, textAlignVertical: 'top' }} hint="Typed answers get grammar feedback, but no fluency or pace." />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button kind="secondary" label="Speak instead" icon="mic" onPress={() => setTyping(false)} style={{ flex: 1 }} />
              <Button label="Send" onPress={submit} disabled={!text.trim() || !(phase === 'ready' || phase === 'listening' || canInterrupt)} style={{ flex: 1 }} />
            </View>
          </View>
        ) : (
          <>
            <Orb testID="orb" mode={ORB[phase]} level={talk.level} size={104} icon={phase === 'failed' ? 'refresh-cw' : undefined} label={main.label} onPress={main.press ? () => void main.press!() : undefined} />
            <T testID="status" v="label" tone="inkSoft" accessibilityLiveRegion="polite" style={{ textAlign: 'center', marginTop: -6 }}>{main.status}</T>
            <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', marginTop: 6 }}>
              <Button kind="quiet" icon="edit-3" label="Type" onPress={() => setTyping(true)} disabled={!canPause} />
              <Button kind="quiet" icon="rotate-ccw" label="Hear again" onPress={() => void say(lastPartner!.text)} disabled={!lastPartner || phase !== 'ready'} />
              <Button testID="end" kind="quiet" icon="square" label="End" onPress={() => void talk.end()} disabled={phase === 'opening' || phase === 'sending' || phase === 'ending'} />
            </View>
          </>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

function Line({ who, text }: { who: string; text: string }) {
  return (
    <View style={{ gap: 2, paddingRight: 32 }}>
      <T v="label" tone="inkFaint">{who}</T>
      <T style={{ fontSize: 18, lineHeight: 27 }}>{text}</T>
    </View>
  );
}
function Mine({ text, live }: { text: string; live?: boolean }) {
  const c = useColors();
  return (
    <View testID={live ? 'captions' : undefined} style={{ alignSelf: 'flex-end', maxWidth: '88%', backgroundColor: live ? c.warmSoft : c.sunken, borderRadius: radius.l, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 11 }}>
      <T tone={live ? 'inkSoft' : 'ink'}>{text}</T>
    </View>
  );
}
