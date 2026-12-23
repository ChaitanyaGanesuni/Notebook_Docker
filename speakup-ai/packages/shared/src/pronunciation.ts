import { normalizeWord, tokenize } from './metrics';

export interface PronunciationWord {
  word: string;
  ipa: string;
  tip: string;
}

export type Intonation = 'RISING' | 'FALLING';

export interface PronunciationSet {
  key: string;
  label: string;
  kind: 'SOUND' | 'WORDS' | 'STRESS' | 'INTONATION';
  why: string;
  howTo: string;
  words: readonly PronunciationWord[];
  /** *asterisks* mark the stressed words. */
  sentences: readonly { text: string; intonation?: Intonation }[];
  /** Spellings that usually contain the sound; used to link missed words to a set. */
  pattern?: RegExp;
}

export const PRONUNCIATION_SETS: readonly PronunciationSet[] = [
  { key: 'th', label: 'th: think, this', kind: 'SOUND', why: 'Often replaced by t, d or s, which changes words: "three" becomes "tree".', howTo: 'Put the tip of your tongue lightly between your teeth and let air pass. Add voice for "this".', pattern: /th/,
    words: [{ word: 'think', ipa: '/θɪŋk/', tip: 'Tongue between the teeth, no voice.' }, { word: 'three', ipa: '/θriː/', tip: 'Not "tree": keep air flowing.' }, { word: 'though', ipa: '/ðoʊ/', tip: 'Same tongue position, with voice.' }, { word: 'method', ipa: '/ˈmeθəd/', tip: 'Soft th in the middle, stress on ME.' }, { word: 'throughput', ipa: '/ˈθruːpʊt/', tip: 'THROUGH-put.' }, { word: 'algorithm', ipa: '/ˈælɡərɪðəm/', tip: 'The th has voice: AL-go-ri-thum.' }],
    sentences: [{ text: 'I *think* there are *three* other methods.' }, { text: 'They *thought* the throughput was *better*.' }] },
  { key: 'v-w', label: 'v and w: very, well', kind: 'SOUND', why: 'Mixing them turns "vest" into "west".', howTo: 'For v, touch your lower lip with your top teeth. For w, round both lips and touch nothing.', pattern: /^(v|w)|v/,
    words: [{ word: 'very', ipa: '/ˈveri/', tip: 'Teeth on the lower lip.' }, { word: 'well', ipa: '/wel/', tip: 'Round lips, no teeth.' }, { word: 'service', ipa: '/ˈsɜːrvɪs/', tip: 'A clear v in the middle.' }, { word: 'wave', ipa: '/weɪv/', tip: 'w to start, v to finish.' }, { word: 'overview', ipa: '/ˈoʊvərvjuː/', tip: 'Two v sounds: O-ver-view.' }, { word: 'workaround', ipa: '/ˈwɜːrkəraʊnd/', tip: 'Round your lips first.' }],
    sentences: [{ text: 'We have a *very* wide *view* of the valley.' }, { text: 'The *web* service was *never* very *slow*.' }] },
  { key: 'short-long-i', label: 'ship and sheep', kind: 'SOUND', why: 'Length and mouth shape separate "live" from "leave".', howTo: 'Short: relaxed mouth, quick. Long: smile a little and hold.', pattern: /ee|ea|i[^aeiou]e?$/,
    words: [{ word: 'ship', ipa: '/ʃɪp/', tip: 'Short and relaxed.' }, { word: 'sheep', ipa: '/ʃiːp/', tip: 'Long, slight smile.' }, { word: 'live', ipa: '/lɪv/', tip: 'Short, as in "I live here".' }, { word: 'leave', ipa: '/liːv/', tip: 'Long.' }, { word: 'release', ipa: '/rɪˈliːs/', tip: 'Short then long: ri-LEES.' }, { word: 'team', ipa: '/tiːm/', tip: 'Hold the vowel.' }],
    sentences: [{ text: 'The *team* will *ship* the release this *week*.' }, { text: 'I *live* near here, but I *leave* at *six*.' }] },
  { key: 'z-s', label: 'z and s: prize, price', kind: 'SOUND', why: 'Many plural and verb endings are really z: "is", "users", "goes".', howTo: 'Same mouth for both. For z, switch your voice on and feel your throat buzz.', pattern: /z|s$/,
    words: [{ word: 'zero', ipa: '/ˈzɪroʊ/', tip: 'Buzz from the start.' }, { word: 'price', ipa: '/praɪs/', tip: 'No buzz at the end.' }, { word: 'prize', ipa: '/praɪz/', tip: 'Buzz at the end.' }, { word: 'users', ipa: '/ˈjuːzərz/', tip: 'Two buzzes.' }, { word: 'resize', ipa: '/ˌriːˈsaɪz/', tip: 's first, z last.' }, { word: 'business', ipa: '/ˈbɪznəs/', tip: 'BIZ-nis, two syllables.' }],
    sentences: [{ text: 'The *prices* are the *same* for all *users*.' }, { text: 'Our *business* always *closes* at *six*.' }] },
  { key: 'final-consonants', label: 'Word endings: asked, tests', kind: 'SOUND', why: 'Dropped endings hide tense and plurals, so grammar sounds wrong even when it is right.', howTo: 'Finish the word. Say the last sound lightly but do not add a vowel after it.', pattern: /(ed|sts|sks|cts|lds|nds|pts|ths)$/,
    words: [{ word: 'asked', ipa: '/æskt/', tip: 'One syllable: askt.' }, { word: 'tests', ipa: '/tests/', tip: 'Finish with ts.' }, { word: 'worked', ipa: '/wɜːrkt/', tip: 'One syllable, ends in t.' }, { word: 'changed', ipa: '/tʃeɪndʒd/', tip: 'One syllable, ends in d.' }, { word: 'objects', ipa: '/ˈɑːbdʒɪkts/', tip: 'End with kts.' }, { word: 'months', ipa: '/mʌnθs/', tip: 'A light th before the s.' }],
    sentences: [{ text: 'I *asked* why the *tests* had *stopped*.' }, { text: 'We *changed* it and it *worked* for *months*.' }] },
  { key: 'r-l', label: 'r and l: right, light', kind: 'SOUND', why: 'Mixing them changes the word, and r after a vowel can disappear.', howTo: 'For l, press the tongue tip behind your top teeth. For r, pull it back and touch nothing.', pattern: /^(r|l)|rl|lr/,
    words: [{ word: 'right', ipa: '/raɪt/', tip: 'Tongue touches nothing.' }, { word: 'light', ipa: '/laɪt/', tip: 'Tongue tip behind the teeth.' }, { word: 'really', ipa: '/ˈriːəli/', tip: 'r then l.' }, { word: 'parallel', ipa: '/ˈpærəlel/', tip: 'PA-ra-lel.' }, { word: 'reliable', ipa: '/rɪˈlaɪəbl/', tip: 'ri-LIE-a-bul.' }, { word: 'library', ipa: '/ˈlaɪbreri/', tip: 'Keep both r sounds.' }],
    sentences: [{ text: 'The *library* runs *really* well in *parallel*.' }, { text: 'Turn *right* at the *red light*.' }] },
  { key: 'tech-words', label: 'Technical words people mispronounce', kind: 'WORDS', why: 'You say these every day at work. Getting them right removes a lot of confusion.', howTo: 'Listen first, then copy the rhythm. The capital syllable is the strong one.',
    words: [{ word: 'cache', ipa: '/kæʃ/', tip: 'Same as "cash".' }, { word: 'queue', ipa: '/kjuː/', tip: 'Just the letter Q.' }, { word: 'schema', ipa: '/ˈskiːmə/', tip: 'SKEE-ma.' }, { word: 'architecture', ipa: '/ˈɑːrkɪtektʃər/', tip: 'AR-ki-tek-cher.' }, { word: 'asynchronous', ipa: '/eɪˈsɪŋkrənəs/', tip: 'ay-SING-kra-nus.' }, { word: 'height', ipa: '/haɪt/', tip: 'Ends in t, not th.' }, { word: 'determine', ipa: '/dɪˈtɜːrmɪn/', tip: 'Ends like "min", not "mine".' }, { word: 'hierarchy', ipa: '/ˈhaɪərɑːrki/', tip: 'HI-er-ar-kee.' }],
    sentences: [{ text: 'The *cache* sits between the *queue* and the *database*.' }, { text: 'We *changed* the *schema*, not the *architecture*.' }] },
  { key: 'word-stress', label: 'Word stress: DEvelop or deVElop?', kind: 'STRESS', why: 'English listeners recognise words by the strong syllable, so wrong stress is harder to follow than an accent.', howTo: 'Make the strong syllable longer, louder and a little higher. Rush the others.',
    words: [{ word: 'develop', ipa: '/dɪˈveləp/', tip: 'de-VE-lop.' }, { word: 'component', ipa: '/kəmˈpoʊnənt/', tip: 'com-PO-nent.' }, { word: 'colleague', ipa: '/ˈkɑːliːɡ/', tip: 'COL-league.' }, { word: 'opportunity', ipa: '/ˌɑːpərˈtuːnəti/', tip: 'op-por-TU-ni-ty.' }, { word: 'analysis', ipa: '/əˈnæləsɪs/', tip: 'a-NA-ly-sis.' }, { word: 'necessary', ipa: '/ˈnesəseri/', tip: 'NE-ces-sa-ry.' }],
    sentences: [{ text: 'My *colleague* did the *analysis*.' }, { text: 'It is a great *opportunity* to *develop* new skills.' }] },
  { key: 'sentence-stress', label: 'Sentence rhythm', kind: 'STRESS', why: 'If every word is equally strong, you sound robotic and the point gets lost.', howTo: 'Lean on the marked words. Make the small words quick and quiet.',
    words: [],
    sentences: [{ text: 'I *finished* the *report*, but I *haven\'t sent* it.' }, { text: 'We can *fix* the *problem* by *Friday*.' }, { text: 'It\'s *not* a *code* issue, it\'s a *data* issue.' }, { text: '*Thank* you for your *time* today.' }] },
  { key: 'intonation', label: 'Intonation: questions and statements', kind: 'INTONATION', why: 'A flat voice can sound bored or unsure. A falling end sounds certain; a rising end invites an answer.', howTo: 'For yes or no questions, let your voice climb at the end. For statements and "wh" questions, let it fall.',
    words: [],
    sentences: [{ text: 'Are you *ready*?', intonation: 'RISING' }, { text: 'I am *ready*.', intonation: 'FALLING' }, { text: 'Can we *start* the *meeting*?', intonation: 'RISING' }, { text: 'What do you *suggest*?', intonation: 'FALLING' }, { text: 'We should *deploy* it *tomorrow*.', intonation: 'FALLING' }] },
];

export const findPronunciationSet = (key: string) => PRONUNCIATION_SETS.find((s) => s.key === key);
export const plainSentence = (marked: string) => marked.replace(/\*/g, '');

export type WordVerdict = 'CLEAR' | 'DIFFERENT' | 'MISSING' | 'EXTRA';

export interface AssessedWord {
  word: string;
  verdict: WordVerdict;
  /** What speech-to-text heard instead. */
  heardAs?: string;
  /** 0..100, only from a dedicated pronunciation service. */
  accuracy?: number;
  phonemes?: { symbol: string; accuracy: number }[];
}

const NUMBER_WORDS: Record<string, string> = { '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten' };
/** Spellings that sound identical, so a mismatch says nothing about pronunciation. */
const HOMOPHONES: readonly (readonly string[])[] = [
  ['cache', 'cash'], ['queue', 'q', 'cue'], ['right', 'write', 'rite'], ['three', 'thre'], ['price', 'pryce'], ['their', 'there', "they're"], ['wave', 'waive'],
  ['week', 'weak'], ['our', 'hour'], ['four', 'for'], ['two', 'to', 'too'], ['six', 'sics'], ['through', 'threw'], ['throughput', 'through-put'], ['prize', 'pries'],
  ['light', 'lite'], ['team', 'teem'], ['zero', 'xero'], ['ship', 'schip'], ['i', 'eye'], ['here', 'hear'], ['sent', 'cent'], ['resize', 're-size'], ['though', 'tho'],
];
const canonical = (raw: string) => {
  const w = NUMBER_WORDS[raw] ?? raw;
  return HOMOPHONES.find((group) => group.includes(w))?.[0] ?? w;
};

/** A swap costs slightly more than half a skip-and-add pair, so correct words are never sacrificed to a tie. */
const GAP = 10;
const SWAP = 11;

/** Aligns what was asked for with what was heard (edit distance), word by word. */
export function alignWords(target: string, heard: string): AssessedWord[] {
  const t = tokenize(target);
  const h = tokenize(heard);
  const same = (i: number, j: number) => canonical(t[i - 1]!) === canonical(h[j - 1]!);
  const cost: number[][] = Array.from({ length: t.length + 1 }, (_, i) => Array.from({ length: h.length + 1 }, (_, j) => (i === 0 ? j * GAP : j === 0 ? i * GAP : 0)));
  for (let i = 1; i <= t.length; i++)
    for (let j = 1; j <= h.length; j++)
      cost[i]![j] = Math.min(cost[i - 1]![j - 1]! + (same(i, j) ? 0 : SWAP), cost[i - 1]![j]! + GAP, cost[i]![j - 1]! + GAP);

  const out: AssessedWord[] = [];
  let i = t.length;
  let j = h.length;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && cost[i]![j] === cost[i - 1]![j - 1]! + (same(i, j) ? 0 : SWAP)) {
      out.push(same(i, j) ? { word: t[i - 1]!, verdict: 'CLEAR' } : { word: t[i - 1]!, verdict: 'DIFFERENT', heardAs: h[j - 1]! });
      i--; j--;
    } else if (i > 0 && cost[i]![j] === cost[i - 1]![j]! + GAP) {
      out.push({ word: t[i - 1]!, verdict: 'MISSING' });
      i--;
    } else {
      out.push({ word: h[j - 1]!, verdict: 'EXTRA' });
      j--;
    }
  }
  return out.reverse();
}

export function recognisedShare(words: AssessedWord[]): number {
  const target = words.filter((w) => w.verdict !== 'EXTRA');
  return target.length ? Math.round((target.filter((w) => w.verdict === 'CLEAR').length / target.length) * 100) : 0;
}

/** The practice set that best matches words the learner had trouble with. */
export function setForWords(words: string[]): PronunciationSet | undefined {
  const normal = words.map(normalizeWord);
  const direct = PRONUNCIATION_SETS.find((s) => s.words.some((w) => normal.includes(w.word)));
  if (direct) return direct;
  let best: { set: PronunciationSet; hits: number } | undefined;
  for (const set of PRONUNCIATION_SETS) {
    if (!set.pattern) continue;
    const hits = normal.filter((w) => set.pattern!.test(w)).length;
    if (hits > (best?.hits ?? 0)) best = { set, hits };
  }
  return best?.set;
}
