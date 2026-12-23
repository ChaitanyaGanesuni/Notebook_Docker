import { BASIS_LABELS, formatDuration, MIN_WORDS_TO_SCORE, missingFrom, SCORE_CATEGORIES, SCORE_LABELS, type MessageDto, type SessionDetailDto, type SessionFeedback } from '@speakup/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { RecordingButton, SayButton } from '@/features/AudioButton';
import { finishSession } from '@/features/finish';
import { finishFor } from '@/features/lastFinish';
import { MODE_NAME, when } from '@/features/SessionList';
import { api, messageOf } from '@/lib/api';
import { useRefreshAll, useSessionDetail } from '@/lib/queries';
import { Button, Card, Failed, Icon, List, Loading, Meter, Notice, Row, Screen, Section, T, useAsk, useGoBack } from '@/ui';
import { Ring } from '@/ui/Ring';
import { SpeechRibbon } from '@/ui/SpeechRibbon';
import { useColors } from '@/ui/theme';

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
    <Screen back title={s.title} subtitle={`${MODE_NAME[s.mode]} · ${when(s.endedAt ?? s.startedAt)}`}
      footer={<View style={{ flexDirection: 'row', gap: 10 }}><Button kind="secondary" label="Practise again" onPress={again} style={{ flex: 1 }} />{done?.lesson ? <Button label="Back to today" onPress={() => router.dismissTo(`/lesson/${done.lesson!.day}`)} style={{ flex: 1 }} /> : <Button label="Done" onPress={back} style={{ flex: 1 }} />}</View>}>
      {done?.lesson?.completed ? <Notice kind="good">{`Day ${done.lesson.day} complete${done.lesson.score !== null ? `, with a score of ${done.lesson.score}` : ''}.`}</Notice> : null}
      {done?.changes.map((c) => <Notice key={c} kind="good">{c}</Notice>)}
      {f ? <Feedback s={s} f={f} /> : <Notice>This session has no feedback, because its transcript was deleted or it was never finished.</Notice>}
      <Transcript s={s} />
      <Manage s={s} />
    </Screen>
  );
}

const GAPS = {
  EVALUATION: 'No AI model answered, so this feedback uses only what was measured in your recording. Grammar and wording were not judged.',
  INTERVIEW_REPORT: 'The AI did not deliver the interview part of this report.',
  WORDS: `You said fewer than ${MIN_WORDS_TO_SCORE} words, which is too little to judge grammar and wording.`,
};
/** Says what is missing from the feedback, and asks the AI for it again. */
function Gap({ s, f }: { s: SessionDetailDto; f: SessionFeedback }) {
  const refresh = useRefreshAll();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const missing = s.messages.some((m) => m.text) ? missingFrom(s.mode, f) : null;
  if (!missing) return null;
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
      <Notice kind={missing === 'WORDS' ? undefined : 'warn'}>{GAPS[missing]}</Notice>
      {missing === 'WORDS' ? null : <Button kind="secondary" icon="refresh-cw" label="Ask the AI again" onPress={() => void askAgain()} busy={busy} />}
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
  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20, flexWrap: 'wrap' }}>
          <Ring value={(f.overall ?? 0) / 100} label={f.overall === null ? 'No overall score' : `Overall ${f.overall} out of 100`}>
            <T v="number">{f.overall ?? '–'}</T>
            <T v="label" tone="inkSoft">Overall</T>
          </Ring>
          <T style={{ flex: 1, minWidth: 200 }}>{f.summary}</T>
        </View>
        <Gap s={s} f={f} />
      </Card>

      {f.didWell.length || f.toImprove.length ? (
        <Card>
          {f.didWell.map((t) => <Point key={t} icon="check" tone="good">{t}</Point>)}
          {f.toImprove.map((t) => <Point key={t} icon="arrow-up-right" tone="warm">{t}</Point>)}
        </Card>
      ) : null}

      {f.interview ? <Interview r={f.interview} /> : null}

      {f.hesitations.length || timed ? (
        <Section title="Where you hesitated">
          <Card>
            {s.messages.filter((x) => x.metrics && x.metrics.timingSource !== 'NONE').slice(0, 6).map((x) => <SpeechRibbon key={x.id} metrics={x.metrics!} />)}
            {f.hesitations.length ? f.hesitations.map((h) => <T key={h.text} v="small">{h.text}</T>) : <T v="small" tone="inkSoft">No long pauses. Your speech was connected.</T>}
            <T v="small" tone="inkSoft">{f.pace.message}</T>
            <T v="small" tone="inkFaint">Each line is one answer drawn to scale: solid is voice, gaps are silence.</T>
          </Card>
        </Section>
      ) : null}

      {f.mistakes.length ? (
        <Section title="Say it like this">
          {f.mistakes.map((x) => <Better key={x.said} said={x.said} better={x.better} why={x.why} />)}
        </Section>
      ) : null}
      {f.betterExpressions.length ? (
        <Section title="More natural ways">
          {f.betterExpressions.map((x) => <Better key={x.said} said={x.said} better={x.natural} />)}
        </Section>
      ) : null}

      {f.words.length ? (
        <Section title="Words to use next time" action={{ label: 'Your words', onPress: () => router.push('/words') }}>
          <List>{f.words.map((w, i) => <Row key={w.term} title={w.term} detail={`${w.meaning}\n“${w.example}”`} right={<SayButton text={`${w.term}. ${w.example}`} />} last={i === f.words.length - 1} />)}</List>
        </Section>
      ) : null}
      {f.pronunciationFocus.length ? (
        <Section title="Pronunciation to practise">
          <List>{f.pronunciationFocus.map((x, i) => <Row key={x.setKey} icon="volume-2" title={x.label} detail={x.reason} onPress={() => router.push(`/pronounce/${x.setKey}`)} last={i === f.pronunciationFocus.length - 1} />)}</List>
        </Section>
      ) : null}

      <Section title="Scores">
        <Card style={{ gap: 18 }}>
          {SCORE_CATEGORIES.map((k) => {
            const v = f.scores[k];
            return (
              <View key={k} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12 }}>
                  <T v="strong">{SCORE_LABELS[k]}</T>
                  <T v="strong">{v.value ?? '–'}</T>
                </View>
                {v.value !== null ? <Meter value={v.value / 100} label={`${SCORE_LABELS[k]} ${v.value} out of 100`} /> : null}
                <T v="small" tone="inkFaint">{v.value === null ? (v.reason ?? 'Not judged this time.') : v.basis ? BASIS_LABELS[v.basis] : ''}</T>
              </View>
            );
          })}
          <T v="small" tone="inkFaint">Confidence indicators describe how your speech sounds from outside: pauses, length of answers, fillers. They say nothing about how you felt.</T>
        </Card>
      </Section>
      <Section title="Numbers">
        <Card style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 18, columnGap: 0 }}>
          {facts.map(([label, value, note]) => (
            <View key={label} style={{ width: '50%', paddingRight: 12, gap: 1 }}>
              <T v="label" tone="inkSoft">{label}</T>
              <T v="heading">{value}</T>
              {note ? <T v="small" tone="inkFaint">{note}</T> : null}
            </View>
          ))}
          <T v="small" tone="inkFaint">Speech-to-text often leaves out “um” and tidies small slips, so fillers and grammar errors can be higher than shown.</T>
        </Card>
      </Section>
      <Card tone="sunken">
        <T v="label" tone="inkSoft">Next challenge</T>
        <T v="heading">{f.nextChallenge}</T>
      </Card>
    </>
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
  return <View accessible accessibilityLabel={`${tone === 'good' ? 'Did well' : 'To improve'}: ${children}`} style={{ flexDirection: 'row', gap: 12 }}><View style={{ paddingTop: 2 }}><Icon name={icon} size={18} tone={tone} /></View><T style={{ flex: 1 }}>{children}</T></View>;
}

function Better({ said, better, why }: { said: string; better: string; why?: string }) {
  return (
    <Card style={{ flexDirection: 'row', alignItems: 'center' }}>
      <View style={{ flex: 1, gap: 6 }}>
        <T v="small" tone="inkFaint">You said: “{said}”</T>
        <T v="strong" style={{ fontSize: 17, lineHeight: 25 }}>{better}</T>
        {why ? <T v="small" tone="inkSoft">{why}</T> : null}
      </View>
      <SayButton text={better} />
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
        <Icon name={open ? 'chevron-up' : 'chevron-down'} tone="inkSoft" />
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
        {audio ? <Row icon="mic-off" title="Delete the recordings" chevron={false} onPress={() => void run({ title: 'Delete the recordings?', body: 'The transcript and scores stay.', label: 'Delete recordings', path: `/sessions/${s.id}/audio` })} /> : null}
        {s.messages.length ? <Row icon="file-minus" title="Delete the transcript" chevron={false} onPress={() => void run({ title: 'Delete the transcript?', body: 'Everything you said is removed, with its quotes in the feedback. Scores and numbers stay.', label: 'Delete transcript', path: `/sessions/${s.id}/transcript` })} /> : null}
        <Row icon="trash-2" title="Delete this session" titleTone="bad" chevron={false} last onPress={() => void run({ title: 'Delete this session?', body: 'Its transcript, recordings, feedback and scores are removed for good.', label: 'Delete session', path: `/sessions/${s.id}`, leave: true })} />
      </List>
    </Section>
  );
}
