import { z } from 'zod';
import { MIN_WORDS_TO_SCORE } from './scoring';
import type { ScoreCard, ScoreCategory, SessionMode, SpeechMetricsResult } from './types';

const score = z.number().min(0).max(100);
const line = z.string().trim().min(1).max(600);

/** What the language model returns after a session. Kept flat so small, free models can follow it. */
export const AiEvaluationSchema = z.object({
  scores: z.object({ clarity: score, grammar: score, vocabulary: score, sentenceConstruction: score }),
  summary: line,
  didWell: z.array(line).min(1).max(4),
  toImprove: z.array(line).min(1).max(4),
  mistakes: z
    .array(z.object({ said: line, better: line, why: line }))
    .max(5),
  betterExpressions: z.array(z.object({ said: line, natural: line })).max(4),
  words: z.array(z.object({ term: z.string().trim().min(1).max(60), meaning: line, example: line })).max(5),
  nextChallenge: line,
});
export type AiEvaluation = z.infer<typeof AiEvaluationSchema>;

export const AiInterviewReportSchema = z.object({
  communicationScore: score,
  communicationNotes: line,
  explanationScore: score,
  explanationNotes: line,
  /** Comments on content, kept out of every language score. */
  technicalNotes: line,
  unclearMoments: z.array(z.object({ said: line, problem: line })).max(3),
  improvedAnswers: z.array(z.object({ question: line, improved: z.string().trim().min(1).max(1200) })).max(3),
  structureTip: line,
});
export type AiInterviewReport = z.infer<typeof AiInterviewReportSchema>;

export const AiPromptSetSchema = z.object({ prompts: z.array(z.string().trim().min(8).max(400)).min(1).max(8) });

export interface Hesitation {
  text: string;
  pauseMs: number;
}

export interface SessionFeedback {
  /** AI: model judgement plus measurements. METRICS_ONLY: no model was reachable, nothing is invented. */
  source: 'AI' | 'METRICS_ONLY';
  overall: number | null;
  scores: ScoreCard;
  summary: string;
  didWell: string[];
  toImprove: string[];
  mistakes: { said: string; better: string; why: string }[];
  betterExpressions: { said: string; natural: string }[];
  words: { term: string; meaning: string; example: string }[];
  hesitations: Hesitation[];
  pace: { verdict: 'SLOW' | 'COMFORTABLE' | 'FAST' | 'UNKNOWN'; message: string };
  pronunciationFocus: { setKey: string; label: string; reason: string }[];
  nextChallenge: string;
  weakest: ScoreCategory | null;
  interview?: AiInterviewReport;
  metrics: SpeechMetricsResult;
}

/** What the AI still owes this feedback. WORDS: too little was said, so asking again would not help. */
export function missingFrom(mode: SessionMode, f: SessionFeedback): 'EVALUATION' | 'INTERVIEW_REPORT' | 'WORDS' | null {
  if (f.source === 'METRICS_ONLY') return f.metrics.wordCount < MIN_WORDS_TO_SCORE ? 'WORDS' : 'EVALUATION';
  return mode === 'INTERVIEW' && !f.interview ? 'INTERVIEW_REPORT' : null;
}

export function paceVerdict(wpm: number | null): SessionFeedback['pace'] {
  if (wpm === null) return { verdict: 'UNKNOWN', message: 'There was not enough timed speech to judge your pace.' };
  if (wpm < 90) return { verdict: 'SLOW', message: `${wpm} words per minute is slow for conversation. Aim to connect words into phrases; the speed follows.` };
  if (wpm < 105) return { verdict: 'SLOW', message: `${wpm} words per minute is a little under a natural conversation pace, and easy to follow.` };
  if (wpm <= 165) return { verdict: 'COMFORTABLE', message: `${wpm} words per minute is a comfortable, natural pace. No need to go faster.` };
  return { verdict: 'FAST', message: `${wpm} words per minute is fast. Slow down a little and pause between ideas so listeners can follow.` };
}

/** The places the speaker stopped longest, with the words around them. */
export function describeHesitations(m: SpeechMetricsResult, limit = 4): Hesitation[] {
  return [...m.pauses]
    .filter((p) => p.isLong)
    .sort((a, b) => b.durationMs - a.durationMs)
    .slice(0, limit)
    .map((p) => {
      const secs = (p.durationMs / 1000).toFixed(1);
      const where =
        p.after && p.before ? `between "${p.after}" and "${p.before}"` : p.after ? `after "${p.after}"` : `${(p.startMs / 1000).toFixed(0)} seconds in`;
      return { text: `You stopped for ${secs} seconds ${where}.`, pauseMs: p.durationMs };
    });
}

const loose = (s: string) => s.toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Language models sometimes "correct" sentences nobody said. A quote is kept only when most of its words
 * appear, in order, in the transcript, and the correction actually changes something.
 */
export function isGroundedQuote(quote: string, transcript: string, correction?: string): boolean {
  const q = loose(quote);
  const t = loose(transcript);
  if (!q || (correction !== undefined && loose(correction) === q)) return false;
  if (t.includes(q)) return true;
  const qWords = q.split(' ');
  if (qWords.length < 4) return false;
  const tWords = t.split(' ');
  let best = 0;
  for (let start = 0; start < tWords.length; start++) {
    if (tWords[start] !== qWords[0] && tWords[start] !== qWords[1]) continue;
    const span = tWords.slice(start, start + qWords.length + 3);
    let k = 0;
    let hit = 0;
    for (const w of qWords) {
      const at = span.indexOf(w, k);
      if (at >= 0) {
        hit++;
        k = at + 1;
      }
    }
    best = Math.max(best, hit / qWords.length);
  }
  return best >= 0.8;
}

/** A useful word comes with an example that uses it. Small models sometimes return remarks about grammar here instead. */
export function exampleUsesTerm(term: string, example: string): boolean {
  const words = loose(term).split(' ').filter(Boolean);
  const inExample = loose(example).split(' ');
  // Compare beginnings, so "deployed" counts for "deploy"; half is enough for phrases with irregular verbs.
  const used = words.filter((w) => inExample.some((e) => e.startsWith(w.slice(0, Math.max(3, w.length - 2)))));
  return words.length > 0 && used.length >= words.length / 2;
}
