import {
  AiEvaluationSchema, AiInterviewReportSchema, buildScoreCard, describeHesitations, exampleUsesTerm, findPronunciationSet, IMPROVEMENT_TARGETS, isGroundedQuote, MIN_WORDS_TO_SCORE, overallScore, paceVerdict, rankCategories, setForWords,
  type AiEvaluation, type AiInterviewReport, type Difficulty, type SessionFeedback, type SessionMode, type SpeechMetricsResult, type ScoreCategory,
} from '@speakup/shared';
import { firstAvailable, type Preference, preferred } from '../providers/registry';
import { ProviderError, type LlmProvider } from '../providers/types';
import { evaluationSystem, INTERVIEW_REPORT_SYSTEM } from './prompts';

export interface EvaluationInput {
  mode: SessionMode;
  title: string;
  prompt?: string | null;
  difficulty: Difficulty;
  occupation: string;
  lines: { role: 'USER' | 'ASSISTANT'; text: string }[];
  metrics: SpeechMetricsResult;
  turnCount: number;
  assessedPronunciation?: number | null;
  recognitionConfidence?: number | null;
  /** Words the learner recently struggled to pronounce. */
  troubleWords: string[];
}

const MAX_TRANSCRIPT_CHARS = 24_000;

function transcriptFor(lines: EvaluationInput['lines']): string {
  const text = lines.map((l) => `${l.role === 'USER' ? 'LEARNER' : 'PARTNER'}: ${l.text}`).join('\n');
  // Ten minutes of speech is about 8,000 characters, so this only guards against runaway sessions.
  return text.length <= MAX_TRANSCRIPT_CHARS ? text : `${text.slice(0, MAX_TRANSCRIPT_CHARS)}\n(The transcript was cut here because of its length.)`;
}

function measuredNotes(m: SpeechMetricsResult): string {
  const notes = [`${m.wordCount} words`];
  if (m.wordsPerMinute !== null) notes.push(`${m.wordsPerMinute} words per minute`);
  if (m.longPauseCount) notes.push(`${m.longPauseCount} long pauses`);
  if (m.responseMs !== null) notes.push(`usually started answering after ${(m.responseMs / 1000).toFixed(1)} seconds`);
  if (m.fillers.length) notes.push(`fillers: ${m.fillers.slice(0, 5).map((f) => `${f.term} x${f.count}`).join(', ')}`);
  if (m.repeats.length) notes.push(`restarted words: ${m.repeats.slice(0, 5).map((f) => `${f.term} x${f.count}`).join(', ')}`);
  return notes.join('; ');
}

const spokenBy = (input: EvaluationInput) => input.lines.filter((l) => l.role === 'USER').map((l) => l.text).join('\n');
const material = (input: EvaluationInput) => [{ role: 'user' as const, content: `Measured: ${measuredNotes(input.metrics)}\n\nTranscript:\n${transcriptFor(input.lines)}` }];
/** The parts of the feedback are worth showing without each other, so each may fail alone. */
const attempt = <T>(work: Promise<{ value: T }>) =>
  work.then(({ value }) => value).catch((err: unknown) => {
    if (err instanceof ProviderError) return null;
    throw err;
  });

export async function writeInterviewReport(input: EvaluationInput, llm: readonly LlmProvider[], pref?: Preference | null): Promise<AiInterviewReport | null> {
  const report = await attempt(firstAvailable(preferred(llm, pref), (p, model) => p.json({ system: INTERVIEW_REPORT_SYSTEM, messages: material(input), model, maxTokens: 3500, name: 'interview_report', schema: AiInterviewReportSchema })));
  return report && { ...report, unclearMoments: report.unclearMoments.filter((u) => isGroundedQuote(u.said, spokenBy(input))) };
}

export async function evaluateSession(input: EvaluationInput, llm: readonly LlmProvider[], pref?: Preference | null): Promise<SessionFeedback> {
  if (input.metrics.wordCount < MIN_WORDS_TO_SCORE || !llm.length) return composeFeedback(input, null, null);
  const [ai, interview] = await Promise.all([
    attempt(firstAvailable(preferred(llm, pref), (p, model) => p.json({ system: evaluationSystem(input), messages: material(input), model, maxTokens: 3500, name: 'speaking_evaluation', schema: AiEvaluationSchema }))),
    input.mode === 'INTERVIEW' ? writeInterviewReport(input, llm, pref) : null,
  ]);
  return composeFeedback(input, ai, ai && interview);
}

export function composeFeedback(input: EvaluationInput, ai: AiEvaluation | null, interview: AiInterviewReport | null): SessionFeedback {
  const spoken = spokenBy(input);
  const m = input.metrics;
  const scores = buildScoreCard({ metrics: m, turnCount: input.turnCount, ai: ai?.scores ?? null, assessedPronunciation: input.assessedPronunciation, recognitionConfidence: input.recognitionConfidence });
  const values = Object.fromEntries(Object.entries(scores).flatMap(([k, s]) => (s.value === null ? [] : [[k, s.value]]))) as Partial<Record<ScoreCategory, number>>;
  const ranked = rankCategories(values);
  const weakest = ranked[0] ?? null;
  const measured = observations(m, input.turnCount);
  const focusSet = setForWords(input.troubleWords) ?? findPronunciationSet('final-consonants')!;

  return {
    source: ai ? 'AI' : 'METRICS_ONLY',
    overall: overallScore(scores),
    scores,
    summary: ai?.summary ?? fallbackSummary(m, measured),
    didWell: [...(ai?.didWell ?? []), ...measured.good].slice(0, 4),
    toImprove: [...(ai?.toImprove ?? []), ...measured.work].slice(0, 4),
    mistakes: (ai?.mistakes ?? []).filter((x) => isGroundedQuote(x.said, spoken, x.better)),
    betterExpressions: (ai?.betterExpressions ?? []).filter((x) => isGroundedQuote(x.said, spoken, x.natural)).map(({ said, natural }) => ({ said, natural })),
    words: (ai?.words ?? []).filter((w) => exampleUsesTerm(w.term, w.example) && !spoken.toLowerCase().includes(w.term.toLowerCase())),
    hesitations: describeHesitations(m),
    pace: paceVerdict(m.wordsPerMinute),
    pronunciationFocus: [
      {
        setKey: focusSet.key,
        label: focusSet.label,
        reason: input.troubleWords.length ? `These were unclear in your last practice: ${input.troubleWords.slice(0, 4).join(', ')}.` : focusSet.why,
      },
    ],
    nextChallenge: ai?.nextChallenge ?? (weakest ? IMPROVEMENT_TARGETS[weakest].target : 'Speak for one full minute without stopping. If you get stuck, say what you are stuck on.'),
    weakest,
    ...(interview ? { interview } : {}),
    metrics: m,
  };
}

/** Statements that follow directly from the measurements. */
function observations(m: SpeechMetricsResult, turnCount: number): { good: string[]; work: string[] } {
  const good: string[] = [];
  const work: string[] = [];
  if (m.wordCount < 20) return { good, work: ['Say a little more next time. Two or three full sentences are enough for useful feedback.'] };
  if (m.longPausesPerMinute !== null) {
    if (m.longPausesPerMinute <= 1 && m.speakingMs > 15_000) {
      const count = m.longPauseCount === 0 ? 'no long pauses' : m.longPauseCount === 1 ? 'only one long pause' : `only ${m.longPauseCount} long pauses`;
      good.push(`You kept going: ${count} in ${Math.round(m.speakingMs / 1000)} seconds of speaking.`);
    } else if (m.longPausesPerMinute > 3) work.push(`You had ${m.longPauseCount === 1 ? 'one long pause' : `${m.longPauseCount} long pauses`}. When a word will not come, describe it and keep moving.`);
  }
  if (m.responseMs !== null) {
    if (m.responseMs <= 2000) good.push(`You usually started answering within ${(m.responseMs / 1000).toFixed(1)} seconds.`);
    else if (m.responseMs > 4500) work.push(`You took about ${(m.responseMs / 1000).toFixed(1)} seconds to start. Begin with "Well," or "I think" and let the sentence grow.`);
  }
  if (m.wordCount / Math.max(1, turnCount) >= 35) good.push('You gave full answers instead of one-liners.');
  if (m.fillersPer100Words > 6) work.push(`Fillers came up ${m.fillerCount} times, mostly "${m.fillers[0]!.term}". Try a silent breath instead.`);
  if (m.repeatCount >= 3) work.push(`You restarted "${m.repeats[0]!.term}"${m.repeats.length > 1 ? ' and other words' : ''}. Finish the sentence even if it is not perfect.`);
  return { good, work };
}

function fallbackSummary(m: SpeechMetricsResult, o: { good: string[]; work: string[] }): string {
  if (m.wordCount < 20) return 'That was too short to judge fairly. Try again and give yourself a full minute.';
  return `${o.good[0] ?? `You spoke ${m.wordCount} words.`} ${o.work[0] ?? 'Next time, try to speak for a little longer.'} These notes come from measurements only, because no AI model could be reached for language feedback.`;
}
