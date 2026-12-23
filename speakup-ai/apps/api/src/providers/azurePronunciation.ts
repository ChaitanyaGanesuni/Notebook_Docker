import type { AssessedWord } from '@speakup/shared';
import { normalizeWord } from '@speakup/shared';
import { encodeWav, type DecodedAudio } from '../audio/decode';
import { callProvider, providerError } from './http';
import type { PronunciationProvider, PronunciationResult } from './types';

/** Scores appear directly on the item in REST replies and inside PronunciationAssessment in SDK-style replies. */
interface Scored {
  AccuracyScore?: number;
  FluencyScore?: number;
  CompletenessScore?: number;
  PronScore?: number;
  ErrorType?: string;
  PronunciationAssessment?: Omit<Scored, 'PronunciationAssessment'>;
}
interface AzureReply {
  RecognitionStatus?: string;
  DisplayText?: string;
  NBest?: (Scored & { Display?: string; Words?: (Scored & { Word: string; Phonemes?: (Scored & { Phoneme: string })[] })[] })[];
}
const scores = (s: Scored) => ({ ...s, ...s.PronunciationAssessment });

/** Azure AI Speech pronunciation assessment: phoneme-level scores against a reference text. */
export class AzurePronunciation implements PronunciationProvider {
  readonly id = 'azure';
  readonly label = 'Azure pronunciation assessment';
  readonly model = 'pronunciation-assessment';
  readonly runsOn = 'THIRD_PARTY' as const;

  constructor(private readonly o: { key: string; region: string; timeoutMs: number; baseUrl?: string }) {}

  async assess(audio: DecodedAudio, target: string): Promise<PronunciationResult> {
    const params = Buffer.from(JSON.stringify({ ReferenceText: target, GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive', EnableMiscue: true })).toString('base64');
    const base = this.o.baseUrl ?? `https://${encodeURIComponent(this.o.region)}.stt.speech.microsoft.com`;
    const res = await callProvider(
      this,
      `${base}/speech/recognition/conversation/cognitiveservices/v1?language=en-US&format=detailed`,
      {
        method: 'POST',
        headers: { 'Ocp-Apim-Subscription-Key': this.o.key, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000', Accept: 'application/json', 'Pronunciation-Assessment': params },
        body: new Uint8Array(encodeWav(audio.samples)),
      },
      this.o.timeoutMs,
    );
    const data = (await res.json().catch(() => null)) as AzureReply | null;
    const best = data?.NBest?.[0];
    if (!best) throw providerError(this.id, this.label, 'BAD_OUTPUT');
    const total = scores(best);
    if (typeof total.AccuracyScore !== 'number') throw providerError(this.id, this.label, 'BAD_OUTPUT');

    const words: AssessedWord[] = (best.Words ?? []).map((w) => {
      const s = scores(w);
      const verdict = s.ErrorType === 'Omission' ? 'MISSING' : s.ErrorType === 'Insertion' ? 'EXTRA' : s.ErrorType === 'Mispronunciation' || (s.AccuracyScore ?? 100) < 60 ? 'DIFFERENT' : 'CLEAR';
      return {
        word: normalizeWord(w.Word),
        verdict,
        accuracy: s.AccuracyScore === undefined ? undefined : Math.round(s.AccuracyScore),
        phonemes: (w.Phonemes ?? []).flatMap((p) => {
          const accuracy = scores(p).AccuracyScore;
          return accuracy === undefined ? [] : [{ symbol: p.Phoneme, accuracy: Math.round(accuracy) }];
        }),
      };
    });
    const whole = (n?: number) => (typeof n === 'number' ? Math.round(n) : null);
    return { heardText: best.Display ?? data?.DisplayText ?? '', accuracy: Math.round(total.AccuracyScore), fluency: whole(total.FluencyScore), completeness: whole(total.CompletenessScore), words };
  }
}
