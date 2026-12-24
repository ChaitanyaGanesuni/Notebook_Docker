import { findSoloExercise, formatClock, formatDuration, responseWindow, type ActivityKind } from '@speakup/shared';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { STAGE } from './talk';
import { rememberFinish } from '@/features/lastFinish';
import { nextPrompt } from '@/features/prompts';
import { useSolo } from '@/features/useSolo';
import { useBackButton } from '@/features/useBackButton';
import { useScreenOn } from '@/features/useScreenOn';
import { useRefreshAll } from '@/lib/queries';
import { useMe } from '@/lib/session';
import { css, skyAt } from '@/sky/light';
import { Sky } from '@/sky/Sky';
import { Button, IconButton, Loading, Notice, T, useAsk } from '@/ui';
import { Arc } from '@/ui/Arc';
import { feel } from '@/ui/haptics';
import { Rise } from '@/ui/motion';
import { Scene, sceneOf } from '@/ui/Scene';
import { useStatusBar } from '@/ui/statusBar';
import { Sun } from '@/ui/Sun';
import { CONTENT_WIDTH, OnSky, ROOM } from '@/ui/theme';

const SUN_SIZE = 116;

export default function Solo() {
  const p = useLocalSearchParams<{ mode: 'THINK' | 'SPEECH'; subject: string; prompt?: string; seconds?: string; day?: string; activity?: ActivityKind }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const refresh = useRefreshAll();
  const ask = useAsk();
  const { profile } = useMe();
  const { height } = useWindowDimensions();
  useScreenOn();
  useStatusBar('dark');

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
    if (result.session) {
      feel.done();
      router.replace(`/session/${result.session.id}`);
    } else leaveNow();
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

  if (!exercise) return <View style={{ flex: 1, padding: 24, paddingTop: insets.top + 24, backgroundColor: ROOM.bg }}><Notice kind="bad" action={{ label: 'Go back', onPress: leaveNow }}>This exercise does not exist.</Notice></View>;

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


  // Before the first word the light runs out with the time to begin; once they speak, it grows with every second.
  const beginning = race && live && solo.begunMs === null;
  const left = Math.max(0, 1 - solo.elapsedMs / windowMs);
  const share = Math.min(1, elapsed / seconds);
  const light = beginning ? 0.2 * left : live ? 0.02 + 0.18 * share : 0.06;
  const controls = insets.bottom + 74;
  const horizon = height - controls - SUN_SIZE / 2;
  const dock = phase === 'intro' || live;

  return (
    <OnSky>
      <View style={{ flex: 1, backgroundColor: ROOM.bg }}>
        <Sky light={light} voice={phase === 'recording' ? 'me' : phase === 'sending' ? 'waiting' : 'none'} horizon={dock ? horizon : height * 0.62} sunSize={64} />
        <ScrollView showsVerticalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: insets.top + 84, paddingBottom: 70 }}>
          <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, gap: 22, flexGrow: 1 }}>
            {solo.error ? <Notice kind="bad" action={solo.error.micBlocked && Platform.OS !== 'web' ? { label: 'Open settings', onPress: () => void Linking.openSettings() } : undefined}>{solo.error.message}</Notice> : null}

            {phase === 'intro' ? (
              <Rise key="intro" style={{ gap: 14 }}>
                {race || !prompt ? <T v="display">{exercise.instruction}</T> : <><T v="label" tone="inkSoft">Your topic</T><T v="display">{prompt}</T><T tone="inkSoft">{exercise.instruction}</T></>}
                <T tone="inkSoft">{race ? `The prompt appears when you tap. You have ${windowMs / 1000} seconds to begin, then speak for ${formatDuration(seconds)}.` : `Speak for ${formatDuration(seconds)}. You can stop earlier or go on longer.`}</T>
                {race ? null : !prompt ? <Loading label="Choosing a topic" /> : p.prompt ? null : <Button small kind="secondary" icon="shuffle" label="Another topic" onPress={() => void another()} style={{ alignSelf: 'flex-start' }} />}
              </Rise>
            ) : null}

            {live && prompt ? <Rise key="prompt" from={30} style={{ gap: 14 }}>{scene ? <Scene name={scene} /> : <T v="display" testID="prompt">{prompt}</T>}<T tone="inkSoft">{exercise.instruction}</T></Rise> : null}
            {live && solo.captions ? <View testID="captions" style={{ flexDirection: 'row', gap: 14 }}><View aria-hidden style={{ width: 3, borderRadius: 2, backgroundColor: '#FF7A45' }} /><T style={{ flex: 1, color: ROOM.mine, fontSize: 20, lineHeight: 29 }}>{solo.captions.slice(-400)}</T></View> : null}

            {phase === 'sending' ? <Rise key={solo.stage ?? 'send'} style={{ gap: 10, paddingTop: 40 }}><T v="display">{solo.stage && solo.stage !== 'SENDING' ? STAGE[solo.stage] : 'Writing down what you said'}</T><T tone="inkSoft">This can take a little while with a model on your own computer.</T></Rise> : null}
            {phase === 'saved' ? (
              <Rise style={{ gap: 18 }}>
                <T v="display">Saved on this device</T>
                <T tone="inkSoft">Your server cannot be reached right now. Your feedback arrives once this recording has been sent, which happens by itself when the connection returns.</T>
                <View style={{ gap: 10 }}>
                  <Button label="Another exercise" onPress={() => { void solo.restart(); void another(); }} />
                  <Button kind="secondary" label="Done" onPress={leaveNow} />
                </View>
              </Rise>
            ) : null}
            {phase === 'failed' ? <View style={{ gap: 10 }}><Button label="Send again" onPress={() => void solo.send()} /><Button kind="secondary" label="Record again" onPress={() => void solo.restart()} /></View> : null}
          </View>
        </ScrollView>

        <LinearGradient colors={[css(skyAt(light).top), 'rgba(4, 22, 31, 0)']} locations={[0.55, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: insets.top + 6, paddingBottom: 26, alignItems: 'center' }}>
          <View style={{ width: '100%', maxWidth: CONTENT_WIDTH, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 }}>
            <IconButton filled icon="x" label="Leave" onPress={() => void leave()} disabled={phase === 'sending'} />
            <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 8 }}>
              <T v="strong" numberOfLines={1}>{exercise.title}</T>
              {live ? <T v="label" tone="inkSoft" style={{ fontVariant: ['tabular-nums'] }} accessibilityLabel={`${formatClock(elapsed)} of ${formatClock(seconds)}`}>{`${formatClock(elapsed)} of ${formatClock(seconds)}`}</T> : null}
            </View>
            <IconButton filled icon={phase === 'paused' ? 'play' : 'pause'} label={phase === 'paused' ? 'Continue' : 'Pause'} onPress={() => (phase === 'paused' ? solo.resume() : void solo.pause())} disabled={!live} />
          </View>
        </LinearGradient>

        {dock ? (
          <View style={{ height: controls + SUN_SIZE, alignItems: 'center' }}>
            <View>
              {live ? <Arc size={SUN_SIZE + 34} value={beginning ? left : share} done={!beginning && share >= 1} /> : null}
              <Sun testID="orb" size={SUN_SIZE} mode={phase === 'intro' ? (solo.micState === 'starting' ? 'busy' : 'idle') : phase === 'paused' ? 'paused' : 'listening'} level={solo.level} label={phase === 'intro' ? 'Start speaking' : phase === 'paused' ? 'Continue' : 'Finish'} disabled={!prompt} onPress={() => (phase === 'intro' ? void solo.start() : phase === 'paused' ? solo.resume() : void solo.stop())} />
            </View>
            <T testID="status" v="strong" accessibilityLiveRegion="polite" style={{ textAlign: 'center', paddingHorizontal: 24, marginTop: 26, color: late ? ROOM.mine : ROOM.text }}>{live ? status : prompt ? 'Tap and speak' : 'Choosing a prompt'}</T>
          </View>
        ) : null}
      </View>
    </OnSky>
  );
}
