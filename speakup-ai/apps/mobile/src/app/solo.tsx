import { findSoloExercise, formatClock, formatDuration, responseWindow, type ActivityKind } from '@speakup/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STAGE } from './talk';
import { rememberFinish } from '@/features/lastFinish';
import { nextPrompt } from '@/features/prompts';
import { useSolo } from '@/features/useSolo';
import { useBackButton } from '@/features/useBackButton';
import { useScreenOn } from '@/features/useScreenOn';
import { useRefreshAll } from '@/lib/queries';
import { useMe } from '@/lib/session';
import { Button, Card, IconButton, Loading, Notice, T, useAsk } from '@/ui';
import { Orb } from '@/ui/Orb';
import { Ring } from '@/ui/Ring';
import { Scene, sceneOf } from '@/ui/Scene';
import { CONTENT_WIDTH, radius, useColors } from '@/ui/theme';

export default function Solo() {
  const p = useLocalSearchParams<{ mode: 'THINK' | 'SPEECH'; subject: string; prompt?: string; seconds?: string; day?: string; activity?: ActivityKind }>();
  const c = useColors();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const refresh = useRefreshAll();
  const ask = useAsk();
  const { profile } = useMe();
  useScreenOn();

  const exercise = findSoloExercise(p.subject);
  const seconds = Number(p.seconds) || exercise?.seconds || 60;
  const [prompt, setPrompt] = useState<string | null>(p.prompt ?? null);
  const another = useCallback(async () => {
    setPrompt(null);
    setPrompt(await nextPrompt(p.subject));
  }, [p.subject]);
  useEffect(() => {
    if (!p.prompt && exercise) void nextPrompt(p.subject).then(setPrompt);
  }, [exercise, p.prompt, p.subject]);

  const solo = useSolo({ mode: p.mode, subjectKey: p.subject, prompt, seconds, lessonDay: p.day ? Number(p.day) : undefined, activity: p.activity }, (result) => {
    rememberFinish(result);
    void refresh();
    if (result.session) router.replace(`/session/${result.session.id}`);
    else leaveNow();
  });
  const { phase } = solo;
  const leaveNow = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/')), [router]);
  const leave = useCallback(async () => {
    if (phase === 'sending') return;
    if (phase === 'recording' || phase === 'paused' || phase === 'failed') {
      const go = await ask({ title: 'Leave without finishing?', body: 'This recording will be deleted.', actions: [{ label: 'Delete and leave', kind: 'danger', value: 'go' }, { label: 'Stay', kind: 'quiet', value: 'stay' }] });
      if (go !== 'go') return;
      await solo.restart();
    }
    leaveNow();
  }, [ask, leaveNow, phase, solo]);
  useBackButton(useCallback(() => void leave(), [leave]));

  if (!exercise) return <View style={{ flex: 1, padding: 24, paddingTop: insets.top + 24 }}><Notice kind="bad" action={{ label: 'Go back', onPress: leaveNow }}>This exercise does not exist.</Notice></View>;

  const windowMs = responseWindow(profile.responseLevel);
  // Long talks are prepared, so only short exercises train the quick start.
  const race = p.mode === 'THINK';
  const live = phase === 'recording' || phase === 'paused';
  const scene = prompt ? sceneOf(prompt) : null;
  const elapsed = solo.elapsedMs / 1000;
  const late = race && solo.begunMs === null && solo.elapsedMs > windowMs;
  const status =
    phase === 'paused' ? 'Paused. The microphone is off.'
    : solo.begunMs === null ? (race ? (late ? 'Any word will do. Start now.' : `Begin within ${Math.ceil((windowMs - solo.elapsedMs) / 1000)} s`) : 'Begin when you are ready')
    : elapsed < seconds ? 'Keep going. Tap when you have finished.'
    : 'You reached the time. Finish your thought, then tap.';

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 8 }}>
        <IconButton icon="x" label="Leave" onPress={() => void leave()} disabled={phase === 'sending'} />
        <View style={{ flex: 1, alignItems: 'center' }}><T v="strong" numberOfLines={1}>{exercise.title}</T></View>
        <IconButton icon={phase === 'paused' ? 'play' : 'pause'} label={phase === 'paused' ? 'Continue' : 'Pause'} onPress={() => (phase === 'paused' ? solo.resume() : void solo.pause())} disabled={!live} />
      </View>
      <ScrollView style={{ flex: 1, alignSelf: 'stretch' }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16 }}>
        <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, gap: 20 }}>
          {solo.error ? <Notice kind="bad" action={solo.error.micBlocked && Platform.OS !== 'web' ? { label: 'Open settings', onPress: () => void Linking.openSettings() } : undefined}>{solo.error.message}</Notice> : null}

          {phase === 'intro' ? (
            <>
              <View style={{ gap: 8 }}>
                <T v="title">{exercise.instruction}</T>
                <T tone="inkSoft">{race ? `The prompt appears when you tap. You have ${windowMs / 1000} seconds to begin, then speak for ${formatDuration(seconds)}.` : `Speak for ${formatDuration(seconds)}. You can stop earlier or go on longer.`}</T>
              </View>
              {race ? null : prompt ? (
                <Card>
                  <T v="label" tone="inkSoft">Your topic</T>
                  <T v="heading">{prompt}</T>
                  {p.prompt ? null : <Button kind="quiet" icon="refresh-cw" label="Another topic" onPress={() => void another()} style={{ alignSelf: 'flex-start', marginLeft: -12 }} />}
                </Card>
              ) : <Loading label="Choosing a topic" />}
            </>
          ) : null}

          {live && prompt ? scene ? <Scene name={scene} /> : <T v="title" testID="prompt">{prompt}</T> : null}
          {live ? <T v="small" tone="inkSoft">{exercise.instruction}</T> : null}
          {live && solo.captions ? <View testID="captions" style={{ backgroundColor: c.warmSoft, borderRadius: radius.l, padding: 16 }}><T tone="inkSoft">{solo.captions.slice(-400)}</T></View> : null}

          {phase === 'sending' ? <View style={{ alignItems: 'center', paddingTop: 48, gap: 4 }}><Loading label="Preparing feedback" /><T v="heading">{solo.stage && solo.stage !== 'SENDING' ? STAGE[solo.stage] : 'Writing down what you said'}</T><T v="small" tone="inkSoft">This can take a little while with a model on your own computer.</T></View> : null}
          {phase === 'saved' ? (
            <View style={{ gap: 16, paddingTop: 24 }}>
              <T v="title">Saved on this device</T>
              <T tone="inkSoft">Your server cannot be reached right now. Your feedback arrives once this recording has been sent, which happens by itself when the connection returns.</T>
              <Button label="Another exercise" onPress={() => { void solo.restart(); void another(); }} />
              <Button kind="secondary" label="Done" onPress={leaveNow} />
            </View>
          ) : null}
          {phase === 'failed' ? <View style={{ gap: 10 }}><Button label="Send again" onPress={() => void solo.send()} /><Button kind="secondary" label="Record again" onPress={() => void solo.restart()} /></View> : null}
        </View>
      </ScrollView>
      {phase === 'intro' || live ? (
        <View style={{ alignSelf: 'stretch', alignItems: 'center', borderTopWidth: 1, borderTopColor: c.line, backgroundColor: c.surface, paddingBottom: insets.bottom + 18, paddingTop: 6, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
            {live ? <View style={{ width: 76 }} /> : null}
            <Orb testID="orb" size={104} mode={phase === 'intro' ? (solo.micState === 'starting' ? 'busy' : 'idle') : phase === 'paused' ? 'paused' : 'listening'} level={solo.level} label={phase === 'intro' ? 'Start speaking' : phase === 'paused' ? 'Continue' : 'Finish'} disabled={!prompt} onPress={() => (phase === 'intro' ? void solo.start() : phase === 'paused' ? solo.resume() : void solo.stop())} />
            {live ? (
              <Ring size={76} width={6} color={elapsed >= seconds ? c.good : undefined} value={solo.begunMs === null && race ? 1 - solo.elapsedMs / windowMs : elapsed / seconds} label={`${formatClock(elapsed)} of ${formatClock(seconds)}`}>
                <T v="strong" style={{ fontVariant: ['tabular-nums'] }}>{formatClock(elapsed)}</T>
              </Ring>
            ) : null}
          </View>
          <T testID="status" v="label" tone={late ? 'warm' : 'inkSoft'} accessibilityLiveRegion="polite" style={{ textAlign: 'center', paddingHorizontal: 20 }}>{live ? status : prompt ? 'Tap and speak' : 'Choosing a prompt'}</T>
        </View>
      ) : null}
    </View>
  );
}
