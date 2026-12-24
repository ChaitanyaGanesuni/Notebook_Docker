import { findPronunciationSet, plainSentence, PRONUNCIATION_ITEMS_REQUIRED, type AssessedWord, type Intonation, type PronunciationDto } from '@speakup/shared';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, View } from 'react-native';
import { playSound, SayButton } from '@/features/AudioButton';
import { api, messageOf } from '@/lib/api';
import { useLesson, useRefreshAll } from '@/lib/queries';
import { deviceSettings } from '@/lib/settings';
import type { AudioClip } from '@/lib/localStore.types';
import { discardClip } from '@/lib/upload';
import { Button, Card, Icon, IconButton, Loading, Notice, Screen, T, type IconName } from '@/ui';
import { Rise } from '@/ui/motion';
import { PitchLine } from '@/ui/PitchLine';
import { Sky } from '@/sky/Sky';
import { Sun } from '@/ui/Sun';
import { OnSky, radius, ROOM, useColors } from '@/ui/theme';
import { hush, say } from '@/voice/speaker';
import { MicError, useMicrophone } from '@/voice/useMicrophone';

interface Item {
  /** May hold *stress marks*. */
  text: string;
  ipa?: string;
  tip?: string;
  intonation?: Intonation;
}
/** The server refuses anything longer than 30 seconds. */
const LONGEST_MS = 28_000;

export default function PronounceSet() {
  const { key, text, day } = useLocalSearchParams<{ key: string; text?: string; day?: string }>();
  const set = findPronunciationSet(key);
  const items = useMemo<Item[]>(() => (text ? [{ text }] : set ? [...set.words.map((w) => ({ text: w.word, ipa: w.ipa, tip: w.tip })), ...set.sentences] : []), [set, text]);
  const [at, setAt] = useState(0);
  const item = items[at];
  if (!item) return <Screen back title="Pronunciation"><Notice kind="bad">This exercise does not exist.</Notice></Screen>;
  return (
    <Screen back title={set?.label ?? 'Your own words'} subtitle={set?.howTo}>
      {day ? <LessonCount day={Number(day)} /> : null}
      <Practice key={at} item={item} setKey={set?.key} day={day ? Number(day) : undefined} />
      {items.length > 1 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <IconButton icon="arrow-left" label="Previous" filled disabled={at === 0} onPress={() => setAt(at - 1)} />
          <T v="label" tone="inkSoft">{`${at + 1} of ${items.length}`}</T>
          <IconButton icon="arrow-right" label="Next" filled disabled={at === items.length - 1} onPress={() => setAt(at + 1)} />
        </View>
      ) : null}
    </Screen>
  );
}

function LessonCount({ day }: { day: number }) {
  const n = useLesson(day).data?.pronunciationCount ?? 0;
  return <Notice kind={n >= PRONUNCIATION_ITEMS_REQUIRED ? 'good' : 'info'}>{n >= PRONUNCIATION_ITEMS_REQUIRED ? 'Done for today. You can go back to the lesson, or keep practising.' : `Practise ${PRONUNCIATION_ITEMS_REQUIRED - n} more for today’s lesson.`}</Notice>;
}

function Practice({ item, setKey, day }: { item: Item; setKey?: string; day?: number }) {
  const refresh = useRefreshAll();
  const plain = plainSentence(item.text);
  const [result, setResult] = useState<PronunciationDto | null>(null);
  const [clip, setClip] = useState<AudioClip | null>(null);
  const [busy, setBusy] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [tall, setTall] = useState(0);
  const [sunAt, setSunAt] = useState(200);
  const [error, setError] = useState<{ text: string; blocked?: boolean } | null>(null);
  const stop = useRef<() => void>(() => undefined);
  const held = useRef<AudioClip | null>(null);
  // A short phrase needs no second tap: a pause of a second and a half ends it.
  const mic = useMicrophone((r, ms) => {
    if (r.silentMs > 1500 || ms > LONGEST_MS) stop.current();
  });

  const record = async () => {
    hush();
    setError(null);
    setResult(null);
    try {
      await mic.start({ captions: deviceSettings().captions });
    } catch (err) {
      setError({ text: messageOf(err), blocked: err instanceof MicError && err.code === 'BLOCKED' });
    }
  };
  const finish = async () => {
    stop.current = () => undefined;
    setBusy(true);
    try {
      const r = await mic.stop();
      if (held.current) discardClip(held.current);
      held.current = r.clip;
      setClip(r.clip);
      if (!r.clip) throw new Error('The recording could not be saved. Try once more.');
      setResult(await api.upload<PronunciationDto>('/pronunciation/assess', { text: item.text, setKey, lessonDay: day, clientTranscript: r.transcript }, r.clip));
      void refresh();
    } catch (err) {
      setError({ text: messageOf(err) });
    }
    setBusy(false);
  };
  useEffect(() => {
    if (mic.state === 'recording') stop.current = () => void finish();
  });
  useEffect(
    () => () => {
      hush();
      if (held.current) discardClip(held.current);
    },
    [],
  );
  const compare = async () => {
    setComparing(true);
    await say(plain);
    if (held.current) await playSound(held.current.uri).done;
    setComparing(false);
  };
  const recording = mic.state === 'recording';

  return (
    <View style={{ gap: 24 }}>
      <OnSky>
      <View onLayout={(e) => setTall(e.nativeEvent.layout.height)} style={{ alignItems: 'center', gap: 16, paddingTop: 34, paddingBottom: 24, paddingHorizontal: 20, borderRadius: 32, overflow: 'hidden', backgroundColor: ROOM.bg }}>
        <Sky light={0.08} voice={recording ? 'me' : busy ? 'waiting' : 'none'} horizon={sunAt + 48} sunSize={52} style={{ minHeight: tall }} />
        <Target item={item} />
        {item.ipa ? <T tone="inkSoft">{item.ipa}</T> : null}
        {item.tip ? <T v="small" tone="inkSoft" style={{ textAlign: 'center' }}>{item.tip}</T> : null}
        {item.intonation ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Icon name={item.intonation === 'RISING' ? 'arrow-up-right' : 'arrow-down-right'} size={22} tone="warm" />
            <T v="small" style={{ flexShrink: 1 }}>{item.intonation === 'RISING' ? 'Let your voice climb at the end. Follow this arrow: the computer voice does not always do it.' : 'Let your voice fall at the end.'}</T>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
          <SayButton text={plain} label="Listen" />
          <SayButton text={plain} slow label="Slowly" icon="clock" />
        </View>
        <View onLayout={(e) => setSunAt(e.nativeEvent.layout.y)} style={{ paddingTop: 6 }}><Sun testID="orb" size={96} level={mic.level} mode={recording ? 'listening' : busy || mic.state !== 'idle' ? 'busy' : 'idle'} label={recording ? 'Finish' : 'Say it'} onPress={recording ? () => stop.current() : () => void record()} disabled={busy} /></View>
        <T testID="status" v="strong" accessibilityLiveRegion="polite">{recording ? 'Say it now' : busy ? 'Checking' : result || clip ? 'Say it again' : 'Tap and say it'}</T>
        {clip && !busy && !recording ? (
          <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
            <Button kind="secondary" icon="play" label="Play mine" onPress={() => void playSound(clip.uri)} style={{ flex: 1 }} />
            <Button kind="secondary" icon="repeat" label="Compare" onPress={() => void compare()} busy={comparing} style={{ flex: 1 }} />
          </View>
        ) : null}
      </View>
      </OnSky>
      {error ? <Notice kind="bad" action={error.blocked && Platform.OS !== 'web' ? { label: 'Open settings', onPress: () => void Linking.openSettings() } : undefined}>{error.text}</Notice> : null}
      {busy && !error ? <Loading label="Checking" /> : null}
      {result ? <Rise key={result.id}><Result r={result} /></Rise> : null}
    </View>
  );
}

/** Stressed words are heavier and underlined, so the mark does not depend on colour. */
function Target({ item }: { item: Item }) {
  const parts = item.text.split('*');
  return (
    <T v="hero" accessibilityLabel={plainSentence(item.text)} style={{ textAlign: 'center' }}>
      {parts.map((p, i) => (i % 2 ? <T key={i} v="hero" style={{ textDecorationLine: 'underline', textDecorationColor: '#FFB04E' }}>{p}</T> : <T key={i} v="hero" tone={parts.length > 1 ? 'inkSoft' : 'ink'}>{p}</T>))}
    </T>
  );
}

const VERDICT: Record<AssessedWord['verdict'], { icon: IconName; tone: 'good' | 'warn' | 'bad' | 'inkSoft'; text: string }> = {
  CLEAR: { icon: 'check', tone: 'good', text: 'clear' },
  DIFFERENT: { icon: 'arrows-clockwise', tone: 'warn', text: 'heard differently' },
  MISSING: { icon: 'minus', tone: 'bad', text: 'not heard' },
  EXTRA: { icon: 'plus', tone: 'inkSoft', text: 'extra' },
};

function Result({ r }: { r: PronunciationDto }) {
  const c = useColors();
  const wrong = r.words.filter((w) => w.verdict !== 'CLEAR');
  const pitch = r.intonation;
  return (
    <Card>
      <T v="heading">{r.accuracy !== null ? `Accuracy ${Math.round(r.accuracy)} of 100` : wrong.length ? 'Some words came across differently' : 'Every word was recognised'}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {r.words.map((w, i) => {
          const v = VERDICT[w.verdict];
          return (
            <View key={i} accessible accessibilityLabel={`${w.word}: ${v.text}${w.heardAs ? `, heard as ${w.heardAs}` : ''}`} style={{ borderRadius: radius.m, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: v.tone === 'inkSoft' ? c.sunken : c[`${v.tone}Soft`], gap: 2 }}>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name={v.icon} size={14} tone={v.tone} /><T v="strong">{w.word}</T>{w.accuracy !== undefined ? <T v="label" tone="inkSoft">{Math.round(w.accuracy)}</T> : null}</View>
              {w.heardAs ? <T v="small" tone="inkSoft">heard “{w.heardAs}”</T> : null}
              {w.phonemes?.length ? <T v="small" tone="inkSoft">{w.phonemes.map((p) => `${p.symbol} ${Math.round(p.accuracy)}`).join('  ')}</T> : null}
            </View>
          );
        })}
      </View>
      {pitch && pitch.ending !== 'UNCLEAR' ? (
        <View style={{ gap: 8 }}>
          <PitchLine contour={pitch.contour} />
          <T v="small">{pitch.expected && pitch.ending === pitch.expected ? `Your voice ${pitch.ending === 'RISING' ? 'climbed' : 'fell'} at the end, as it should.` : pitch.expected ? `Your voice ${pitch.ending === 'RISING' ? 'climbed' : pitch.ending === 'FALLING' ? 'fell' : 'stayed level'} at the end. Here it should ${pitch.expected === 'RISING' ? 'climb' : 'fall'}.` : `Your voice ${pitch.ending === 'RISING' ? 'climbed' : pitch.ending === 'FALLING' ? 'fell' : 'stayed level'} at the end.`}</T>
        </View>
      ) : pitch?.expected ? <T v="small" tone="inkSoft">The melody could not be read this time. A quieter room helps.</T> : null}
      <T v="small" tone="inkFaint">{r.validated ? 'Scored sound by sound by a pronunciation service.' : 'Based on which words speech recognition understood. It can guess a word from the sentence around it, so “clear” means understandable, not perfect.'}</T>
    </Card>
  );
}
