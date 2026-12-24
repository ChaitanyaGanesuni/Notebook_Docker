import { BASIS_LABELS, diffWords, formatDuration, MIN_WORDS_TO_SCORE, missingFrom, SCORE_CATEGORIES, SCORE_LABELS, type DiffWord, type MessageDto, type SessionDetailDto, type SessionFeedback } from '@speakup/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useState, type ReactNode } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RecordingButton, SayButton } from '@/features/AudioButton';
import { finishSession } from '@/features/finish';
import { finishFor } from '@/features/lastFinish';
import { MODE_NAME, when } from '@/features/SessionList';
import { api, messageOf } from '@/lib/api';
import { useRefreshAll, useSessionDetail } from '@/lib/queries';
import { Sky } from '@/sky/Sky';
import { Button, Card, Choices, Failed, Icon, IconButton, List, Loading, Meter, Notice, Row, Screen, Section, Stagger, T, useAsk, useGoBack } from '@/ui';
import { Rise, useCount } from '@/ui/motion';
import { SpeechRibbon } from '@/ui/SpeechRibbon';
import { useStatusBar } from '@/ui/statusBar';
import { CONTENT_WIDTH, font, OnSky, useColors } from '@/ui/theme';
import { Voiceprint } from '@/ui/Voiceprint';

const secs = (ms: number) => `${(ms / 1000).toFixed(1)} s`;

export default function Session() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const q = useSessionDetail(id);
  const s = q.data;
  const done = finishFor(id);
  const back = useGoBack();
  if (q.isPending) return <Screen back><Loading label="Loading feedback" /></Screen>;
  if (!s) return <Screen back title="Feedback"><Failed error={q.error} retry={() => void q.refetch()} /></Screen>;
  const f = s.feedback;
  const solo = s.mode === 'THINK' || s.mode === 'SPEECH';
  const again = () => router.replace(`/${solo ? 'solo' : 'talk'}?mode=${s.mode}&subject=${s.subjectKey}`);

  return (
    <Screen hero={<Hero s={s} f={f} back={back} />}
      footer={<View style={{ flexDirection: 'row', gap: 10 }}><Button kind="secondary" label="Practise again" onPress={again} style={{ flex: 1 }} />{done?.lesson ? <Button label="Back to today" onPress={() => router.dismissTo(`/lesson/${done.lesson!.day}`)} style={{ flex: 1 }} /> : <Button label="Done" onPress={back} style={{ flex: 1 }} />}</View>}>
      {done?.lesson?.completed ? <Notice kind="good">{`Day ${done.lesson.day} complete${done.lesson.score !== null ? `, with a score of ${done.lesson.score}` : ''}.`}</Notice> : null}
      {done?.changes.map((c) => <Notice key={c} kind="good">{c}</Notice>)}
      {f ? <Feedback s={s} f={f} /> : <><Notice>This session has no feedback, because its transcript was deleted or it was never finished.</Notice><Transcript s={s} /><Manage s={s} /></>}
    </Screen>
  );
}

/** The score comes up over the learner's own voice, drawn where the horizon was while they spoke. */
function Hero({ s, f, back }: { s: SessionDetailDto; f: SessionFeedback | null; back: () => void }) {
  const insets = useSafeAreaInsets();
  const { height: window } = useWindowDimensions();
  useStatusBar('dark');
  // Without a score, the number is something that is true: how much was said.
  const words = f?.metrics.wordCount ?? 0;
  const score = useCount(f?.overall ?? words, 1500);
  const height = Math.max(400, Math.min(500, window * 0.56)) + insets.top;
  const horizon = height - 128;
  return (
    <OnSky>
      <View style={{ height, overflow: 'hidden' }}>
        <Sky light={0.16} horizon={horizon} sunSize={84} />
        <View style={{ alignSelf: 'center', width: '100%', maxWidth: CONTENT_WIDTH + 40, paddingTop: insets.top + 10, paddingHorizontal: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <IconButton filled icon="arrow-left" label="Back" onPress={back} />
            <View style={{ flex: 1 }}><T v="strong" accessibilityRole="header" numberOfLines={1}>{s.title}</T><T v="label" tone="inkSoft">{`${MODE_NAME[s.mode]} · ${when(s.endedAt ?? s.startedAt)}`}</T></View>
          </View>
          {f ? (
            <Rise from={30} style={{ alignItems: 'center', paddingTop: 22 }}>
              <View accessible accessibilityLabel={f.overall === null ? `${words} words. No overall score` : `Overall ${f.overall} out of 100`} style={{ alignItems: 'center' }}>
                <T style={{ fontFamily: font.display, fontSize: 112, lineHeight: 116, letterSpacing: -4, fontVariant: ['tabular-nums'] }}>{Math.round(score)}</T>
                <T v="strong" tone="inkSoft">{f.overall !== null ? 'Overall' : words < MIN_WORDS_TO_SCORE ? `words. A score needs ${MIN_WORDS_TO_SCORE}.` : 'words, without a score'}</T>
              </View>
            </Rise>
          ) : null}
        </View>
        <View style={{ position: 'absolute', left: 24, right: 24, top: horizon - 52, alignItems: 'center' }}><Voiceprint values={s.voiceprint} height={104} animate color="#FFE3C2" style={{ width: '100%', maxWidth: CONTENT_WIDTH }} /></View>
        {s.voiceprint.length && s.speakingMs ? <T v="label" style={{ position: 'absolute', left: 0, right: 0, bottom: 46, textAlign: 'center' }}>{`Your voice, ${formatDuration(s.speakingMs / 1000)}`}</T> : null}
      </View>
    </OnSky>
  );
}

const GAPS = {
  EVALUATION: 'No AI model answered, so this feedback uses only what was measured in your recording. Grammar and wording were not judged.',
  INTERVIEW_REPORT: 'The AI did not deliver the interview part of this report.',
};
/** Says what is missing from the feedback, and asks the AI for it again. */
function Gap({ s, f }: { s: SessionDetailDto; f: SessionFeedback }) {
  const refresh = useRefreshAll();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const missing = s.messages.some((m) => m.text) ? missingFrom(s.mode, f) : null;
  // Too few words is said by the number at the top already.
  if (!missing || missing === 'WORDS') return null;
  const askAgain = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      const again = (await finishSession(s.id)).session?.feedback;
      if (again && missingFrom(s.mode, again)) setProblem('Still no answer from the AI. Check it under Settings, AI providers, or try again later.');
      await refresh();
    } catch (err) {
      setProblem(messageOf(err));
    }
    setBusy(false);
  };
  return (
    <>
      <Notice kind="warn">{GAPS[missing]}</Notice>
      <Button kind="secondary" icon="arrows-clockwise" label="Ask the AI again" onPress={() => void askAgain()} busy={busy} />
      {problem ? <Notice kind="bad">{problem}</Notice> : null}
    </>
  );
}

function Feedback({ s, f }: { s: SessionDetailDto; f: SessionFeedback }) {
  const router = useRouter();
  const m = f.metrics;
  const timed = m.timingSource !== 'NONE';
  const facts: [string, string, string?][] = [
    ['Time to start', m.responseMs === null ? '–' : secs(m.responseMs), 'from the end of the question to your first word'],
    ['Pace', m.wordsPerMinute === null ? '–' : `${m.wordsPerMinute} words/min`],
    ['Long pauses', timed ? String(m.longPauseCount) : '–', m.longestPauseMs && m.longPauseCount ? `longest ${secs(m.longestPauseMs)}` : undefined],
    ['Spoken', timed ? formatDuration(m.speakingMs / 1000) : '–', `${m.wordCount} words`],
    ['Longest run', timed && m.longestRunMs ? secs(m.longestRunMs) : '–', 'without a long pause'],
    ['Speaking flow', m.continuity === null ? '–' : `${Math.round(m.continuity * 100)}%`, 'of the time there was voice'],
    ['Fillers', String(m.fillerCount), m.fillers.slice(0, 3).map((x) => `“${x.term}”`).join(', ') || 'heard in the transcript'],
    ['Repeats', String(m.repeatCount), m.repeats.slice(0, 2).map((x) => `“${x.term}”`).join(', ') || undefined],
    ['Sentence length', m.averageSentenceLength ? `${m.averageSentenceLength} words` : '–', m.completedSentenceRatio === null ? undefined : `${Math.round(m.completedSentenceRatio * 100)}% finished`],
    ['Word variety', m.vocabularyDiversity === null ? '–' : `${Math.round(m.vocabularyDiversity * 100)}%`, m.overusedWords.length ? `often: ${m.overusedWords.slice(0, 3).map((x) => x.term).join(', ')}` : undefined],
  ];
  const [part, setPart] = useState<'coach' | 'speech' | 'scores'>('coach');
  const answers = s.messages.filter((x) => x.metrics && x.metrics.timingSource !== 'NONE');
  return (
    <View style={{ gap: 24 }}>
      <T v="heading" style={{ fontFamily: font.heading, lineHeight: 28 }}>{f.summary}</T>
      <Gap s={s} f={f} />
      <Choices label="Part of the feedback" value={part} onChange={setPart} options={[{ value: 'coach', label: 'Coaching' }, { value: 'speech', label: 'Your speech' }, { value: 'scores', label: 'Scores' }]} />
      <View key={part} style={{ gap: 28 }}>
        {part === 'coach' ? (
          <Stagger>
            {f.didWell.length || f.toImprove.length ? (
              <Card style={{ gap: 16 }}>
                {f.didWell.map((t) => <Point key={t} icon="check" tone="good">{t}</Point>)}
                {f.toImprove.map((t) => <Point key={t} icon="arrow-up-right" tone="warm">{t}</Point>)}
              </Card>
            ) : null}
            {f.mistakes.length ? <Section title="Say it like this">{f.mistakes.map((x) => <Better key={x.said} said={x.said} better={x.better} why={x.why} />)}</Section> : null}
            {f.interview ? <Interview r={f.interview} /> : null}
            {f.betterExpressions.length ? <Section title="More natural ways">{f.betterExpressions.map((x) => <Better key={x.said} said={x.said} better={x.natural} />)}</Section> : null}
            {f.words.length ? (
              <Section title="Words to use next time" action={{ label: 'Your words', onPress: () => router.push('/words') }}>
                <List>{f.words.map((w, i) => <Row key={w.term} title={w.term} detail={`${w.meaning}\n“${w.example}”`} right={<SayButton text={`${w.term}. ${w.example}`} />} last={i === f.words.length - 1} />)}</List>
              </Section>
            ) : null}
            {f.pronunciationFocus.length ? (
              <Section title="Pronunciation to practise">
                <List>{f.pronunciationFocus.map((x, i) => <Row key={x.setKey} icon="speaker-high" title={x.label} detail={x.reason} onPress={() => router.push(`/pronounce/${x.setKey}`)} last={i === f.pronunciationFocus.length - 1} />)}</List>
              </Section>
            ) : null}
            <Card tone="sunken" style={{ flexDirection: 'row', gap: 14 }}>
              <Icon name="target" size={26} tone="warm" />
              <View style={{ flex: 1, gap: 4 }}><T v="label" tone="inkSoft">Next challenge</T><T v="heading">{f.nextChallenge}</T></View>
            </Card>
          </Stagger>
        ) : part === 'speech' ? (
          <Stagger>
            {timed ? (
              <Section title="Where you hesitated">
                <Card style={{ gap: 18 }}>
                  {answers.slice(0, 6).map((x) => <SpeechRibbon key={x.id} metrics={x.metrics!} animate />)}
                  <T v="small" tone="inkFaint">{`Each shape is one of your answers, from first to last word. ${m.voiceprint ? 'It is wide where your voice was strong; a number is a silence.' : 'Gaps are silence.'}`}</T>
                </Card>
                {f.hesitations.length ? <Card>{f.hesitations.map((h) => <View key={h.text} style={{ flexDirection: 'row', gap: 12 }}><Icon name="clock" size={19} tone="warm" /><T style={{ flex: 1 }}>{h.text}</T></View>)}</Card> : <Notice kind="good">No long pauses. Your speech was connected.</Notice>}
              </Section>
            ) : null}
            <Section title="Numbers">
              {timed ? <Notice>{f.pace.message}</Notice> : null}
              <Card style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 22, columnGap: 0 }}>
                {facts.map(([label, value, note]) => (
                  <View key={label} style={{ width: '50%', paddingRight: 14, gap: 2 }}>
                    <T v="label" tone="inkSoft">{label}</T>
                    <T v="title">{value}</T>
                    {note ? <T v="small" tone="inkFaint">{note}</T> : null}
                  </View>
                ))}
              </Card>
              <T v="small" tone="inkFaint">Speech-to-text often leaves out “um” and tidies small slips, so fillers and grammar errors can be higher than shown.</T>
            </Section>
            <Transcript s={s} />
            <Manage s={s} />
          </Stagger>
        ) : (
          <Stagger>
            <Card style={{ gap: 22 }}>
              {SCORE_CATEGORIES.map((k) => {
                const v = f.scores[k];
                return (
                  <View key={k} style={{ gap: 7 }}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12 }}>
                      <T v="strong">{SCORE_LABELS[k]}</T>
                      <T v="heading">{v.value ?? '–'}</T>
                    </View>
                    {v.value !== null ? <Meter value={v.value / 100} label={`${SCORE_LABELS[k]} ${v.value} out of 100`} /> : null}
                    <T v="label" tone="inkFaint">{v.value === null ? (v.reason ?? 'Not judged this time.') : v.basis ? BASIS_LABELS[v.basis] : ''}</T>
                  </View>
                );
              })}
            </Card>
            <T v="small" tone="inkFaint">Confidence indicators describe how your speech sounds from outside: pauses, length of answers, fillers. They say nothing about how you felt.</T>
          </Stagger>
        )}
      </View>
    </View>
  );
}

function Interview({ r }: { r: NonNullable<SessionFeedback['interview']> }) {
  return (
    <Section title="Interview report">
      <Card>
        {([['How you communicated', r.communicationScore, r.communicationNotes], ['How clearly you explained', r.explanationScore, r.explanationNotes]] as const).map(([label, score, notes]) => (
          <View key={label} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T v="strong">{label}</T><T v="strong">{Math.round(score)}</T></View>
            <Meter value={score / 100} label={`${label} ${Math.round(score)} out of 100`} />
            <T v="small" tone="inkSoft">{notes}</T>
          </View>
        ))}
        <T v="small" tone="inkFaint">AI estimates from your transcript.</T>
      </Card>
      <Card>
        <T v="strong">Technical content</T>
        <T v="small" tone="inkSoft">{r.technicalNotes}</T>
        <T v="small" tone="inkFaint">Kept apart from your language scores.</T>
      </Card>
      {r.unclearMoments.length ? <Card><T v="strong">Hard to follow</T>{r.unclearMoments.map((u) => <View key={u.said} style={{ gap: 2 }}><T v="small">“{u.said}”</T><T v="small" tone="inkSoft">{u.problem}</T></View>)}</Card> : null}
      {r.improvedAnswers.map((a) => (
        <Card key={a.question}>
          <T v="label" tone="inkSoft">{a.question}</T>
          <T>{a.improved}</T>
          <View style={{ flexDirection: 'row' }}><SayButton text={a.improved} label="Hear it" /></View>
        </Card>
      ))}
      <Notice>{r.structureTip}</Notice>
    </Section>
  );
}

function Point({ icon, tone, children }: { icon: 'check' | 'arrow-up-right'; tone: 'good' | 'warm'; children: string }) {
  return <View accessible accessibilityLabel={`${tone === 'good' ? 'Did well' : 'To improve'}: ${children}`} style={{ flexDirection: 'row', gap: 12 }}><Icon name={icon} size={21} tone={tone} /><T style={{ flex: 1 }}>{children}</T></View>;
}

/** Neighbouring words of the same kind, joined, without the words that belong to the other sentence. */
function runs(words: DiffWord[], without: DiffWord['kind']): DiffWord[] {
  const out: DiffWord[] = [];
  for (const w of words) {
    if (w.kind === without) continue;
    const last = out.at(-1);
    if (last?.kind === w.kind) last.text += ` ${w.text}`;
    else out.push({ ...w });
  }
  return out;
}

/** The better sentence, with the words that changed lit up. What was said stays visible above it. */
function Better({ said, better, why }: { said: string; better: string; why?: string }) {
  const c = useColors();
  const words = diffWords(said, better);
  // When most of the sentence is new, marking single words says nothing.
  const mark = words.some((w) => w.kind === 'SAME') && words.filter((w) => w.kind === 'ADDED').length <= words.filter((w) => w.kind === 'SAME').length * 1.5;
  return (
    <Card style={{ gap: 14, padding: 22 }}>
      <View accessible accessibilityLabel={`You said: ${said}`}>
        <T tone="inkFaint" style={{ lineHeight: 25 }}>
          {runs(words, 'ADDED').map((r, i) => <Fragment key={i}>{i ? ' ' : ''}<T tone="inkFaint" style={mark && r.kind === 'REMOVED' ? { textDecorationLine: 'line-through', textDecorationColor: c.bad } : undefined}>{r.text}</T></Fragment>)}
        </T>
      </View>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <T v="heading" accessibilityLabel={better} style={{ flex: 1, lineHeight: 30 }}>
          {runs(words, 'REMOVED').map((r, i) => <Fragment key={i}>{i ? ' ' : ''}<T v="heading" accessibilityRole="text" style={[{ lineHeight: 30 }, mark && r.kind === 'ADDED' ? { backgroundColor: c.goodSoft, color: c.good, borderRadius: 6 } : null]}>{r.text}</T></Fragment>)}
        </T>
        <SayButton text={better} />
      </View>
      {why ? <T v="small" tone="inkSoft">{why}</T> : null}
    </Card>
  );
}

function Transcript({ s }: { s: SessionDetailDto }) {
  const [open, setOpen] = useState(false);
  const c = useColors();
  if (!s.messages.length) return null;
  const line = (m: MessageDto): ReactNode => (
    <View key={m.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label" tone="inkFaint">{m.role === 'USER' ? 'You' : 'Partner'}</T>
        <T>{m.text}</T>
      </View>
      {m.hasAudio ? <RecordingButton messageId={m.id} /> : null}
    </View>
  );
  return (
    <Card>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 32 }}>
        <T v="heading">Transcript</T>
        <Icon name={open ? 'caret-up' : 'caret-down'} size={18} tone="inkSoft" />
      </Pressable>
      {open ? <View style={{ gap: 16, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16 }}>{s.prompt && !s.prompt.startsWith('SCENE:') ? <T v="small" tone="inkSoft">Prompt: {s.prompt}</T> : null}{s.messages.map(line)}</View> : null}
    </Card>
  );
}

function Manage({ s }: { s: SessionDetailDto }) {
  const ask = useAsk();
  const back = useGoBack();
  const refresh = useRefreshAll();
  const [error, setError] = useState<string>();
  const run = async (what: { title: string; body: string; label: string; path: string; leave?: boolean }) => {
    if ((await ask({ title: what.title, body: what.body, actions: [{ label: what.label, kind: 'danger', value: 'yes' }, { label: 'Cancel', kind: 'quiet', value: 'no' }] })) !== 'yes') return;
    try {
      await api.json('DELETE', what.path);
      if (what.leave) back();
      await refresh();
    } catch (err) {
      setError(messageOf(err));
    }
  };
  const audio = s.messages.some((m) => m.hasAudio);
  return (
    <Section title="Your data">
      {error ? <Notice kind="bad">{error}</Notice> : null}
      <List>
        {audio ? <Row icon="microphone-slash" title="Delete the recordings" chevron={false} onPress={() => void run({ title: 'Delete the recordings?', body: 'The transcript and scores stay.', label: 'Delete recordings', path: `/sessions/${s.id}/audio` })} /> : null}
        {s.messages.length ? <Row icon="file-x" title="Delete the transcript" chevron={false} onPress={() => void run({ title: 'Delete the transcript?', body: 'Everything you said is removed, with its quotes in the feedback. Scores and numbers stay.', label: 'Delete transcript', path: `/sessions/${s.id}/transcript` })} /> : null}
        <Row icon="trash" title="Delete this session" titleTone="bad" chevron={false} last onPress={() => void run({ title: 'Delete this session?', body: 'Its transcript, recordings, feedback and scores are removed for good.', label: 'Delete session', path: `/sessions/${s.id}`, leave: true })} />
      </List>
    </Section>
  );
}
