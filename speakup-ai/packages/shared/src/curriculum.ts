import type { SessionMode } from './types';

export type ActivityKind = 'WARMUP' | 'CHALLENGE' | 'CONVERSATION' | 'PRONUNCIATION';

export interface LessonActivity {
  id: ActivityKind;
  kind: ActivityKind;
  title: string;
  detail: string;
  minutes: number;
  /** Set for everything except pronunciation. */
  mode?: SessionMode;
  /** Topic, scenario, interview, exercise or pronunciation-set key. */
  subjectKey: string;
  prompt?: string;
  seconds?: number;
}

export interface CurriculumDay {
  day: number;
  week: 1 | 2 | 3 | 4;
  title: string;
  /** The one idea for the day. */
  coaching: string;
  warmup: { exercise: string; prompt?: string; seconds?: number };
  challenge: { mode: 'SPEECH' | 'THINK'; exercise: string; prompt: string; seconds: number };
  conversation: { mode: 'CONVERSATION' | 'WORKPLACE' | 'INTERVIEW'; key: string; minutes: number };
  pronunciation: string;
}

export const WEEKS = [
  { week: 1, title: 'Build confidence', focus: 'Start speaking without overthinking' },
  { week: 2, title: 'Develop fluency', focus: 'Answer sooner and keep going for 2 to 3 minutes' },
  { week: 3, title: 'Professional communication', focus: 'Meetings, explanations and interviews' },
  { week: 4, title: 'Advanced confidence', focus: '5 to 10 minutes, presentations and natural conversation' },
] as const;

export const TOTAL_DAYS = 30;

const day = (
  n: number, title: string, coaching: string,
  warmup: CurriculumDay['warmup'],
  challenge: [mode: 'SPEECH' | 'THINK', exercise: string, prompt: string, seconds: number],
  conversation: [mode: CurriculumDay['conversation']['mode'], key: string, minutes: number],
  pronunciation: string,
): CurriculumDay => ({
  day: n,
  week: (n <= 7 ? 1 : n <= 14 ? 2 : n <= 21 ? 3 : 4),
  title, coaching, warmup,
  challenge: { mode: challenge[0], exercise: challenge[1], prompt: challenge[2], seconds: challenge[3] },
  conversation: { mode: conversation[0], key: conversation[1], minutes: conversation[2] },
  pronunciation,
});

export const CURRICULUM: readonly CurriculumDay[] = [
  day(1, 'Just start talking', 'Today only one thing counts: that you keep making sound. Mistakes are free.', { exercise: 'think-aloud' }, ['SPEECH', 'one-minute', 'Who you are and what a normal day looks like for you', 60], ['CONVERSATION', 'daily-life', 5], 'th'),
  day(2, 'Name your world', 'Use the English word for what you see before your first language gets there.', { exercise: 'describe-scene' }, ['THINK', 'describe-object', 'Describe three things on your desk without naming them', 60], ['CONVERSATION', 'food', 5], 'short-long-i'),
  day(3, 'Simple sentences win', 'Short, finished sentences beat long, broken ones. Say it, stop, say the next one.', { exercise: 'explain-doing' }, ['SPEECH', 'one-minute', 'A small habit that makes your day better', 60], ['CONVERSATION', 'friends', 6], 'v-w'),
  day(4, 'Answer before you translate', 'Begin with the first words that arrive: "Well, I think…" buys you time in English.', { exercise: 'unexpected-question' }, ['THINK', 'daily-routine', 'Walk me through yesterday, hour by hour', 75], ['CONVERSATION', 'technology', 6], 'final-consonants'),
  day(5, 'Say what you think', 'Give your opinion first and explain it after. It is easier than building up to it.', { exercise: 'finish-sentence' }, ['THINK', 'instant-opinion', 'Is working from home better than the office?', 60], ['CONVERSATION', 'opinions', 6], 'z-s'),
  day(6, 'Talk around missing words', 'When a word will not come, describe it. Fluent speakers do this all the time.', { exercise: 'describe-object' }, ['THINK', 'memory', 'A day from your childhood you still remember clearly', 75], ['CONVERSATION', 'experiences', 7], 'word-stress'),
  day(7, 'First checkpoint', 'Compare today with day 1. Listen for longer answers, not perfect ones.', { exercise: 'think-aloud' }, ['SPEECH', 'one-minute', 'What surprised you about speaking English this week', 90], ['CONVERSATION', 'travel', 7], 'r-l'),

  day(8, 'Shrink the silence', 'The gap before you speak matters more than your speed once you start.', { exercise: 'unexpected-question' }, ['SPEECH', 'impromptu', 'Why sleep matters, explained to a friend who never sleeps enough', 90], ['CONVERSATION', 'daily-life', 7], 'final-consonants'),
  day(9, 'Link your ideas', 'Use "so", "because", "after that" and "for example" to carry you forward.', { exercise: 'daily-routine' }, ['SPEECH', 'two-minutes', 'How your work has changed in the last few years', 120], ['CONVERSATION', 'professional', 7], 'sentence-stress'),
  day(10, 'Paint the scene', 'Describe an event so that someone could draw it: place, people, weather, sound.', { exercise: 'describe-scene' }, ['THINK', 'memory', 'A journey that did not go to plan', 120], ['CONVERSATION', 'travel', 8], 'th'),
  day(11, 'Replace your fillers', 'A silent breath sounds more confident than "um". Close your mouth and breathe.', { exercise: 'think-aloud' }, ['SPEECH', 'two-minutes', 'A tool you could not work without, and why', 120], ['CONVERSATION', 'technology', 8], 'v-w'),
  day(12, 'Richer words', 'Swap "good", "bad" and "very" for the word you really mean.', { exercise: 'instant-opinion' }, ['SPEECH', 'opinion', 'Failure teaches more than success', 150], ['CONVERSATION', 'food', 8], 'tech-words'),
  day(13, 'Tell it in order', 'Beginning, problem, ending. A clear order hides small mistakes.', { exercise: 'instant-story' }, ['SPEECH', 'story', 'A misunderstanding that taught you something', 150], ['CONVERSATION', 'experiences', 8], 'z-s'),
  day(14, 'Three minutes, no script', 'If you get stuck, say what you are stuck on. Keep the sound going.', { exercise: 'finish-sentence' }, ['SPEECH', 'two-minutes', 'A decision that changed your direction', 180], ['CONVERSATION', 'current-affairs', 9], 'intonation'),

  day(15, 'Stand-ups that land', 'Done, doing, blocked. Then stop talking.', { exercise: 'finish-sentence', prompt: 'Yesterday I finished…, and today I am going to…' }, ['SPEECH', 'impromptu', 'Give your stand-up update for a busy day, including one blocker', 90], ['WORKPLACE', 'standup', 7], 'tech-words'),
  day(16, 'Make it simple', 'Lead with the impact. Technical detail comes only if they ask.', { exercise: 'unexpected-question' }, ['SPEECH', 'impromptu', 'Explain Kafka to a manager who has never heard of it', 120], ['WORKPLACE', 'issue-to-manager', 8], 'final-consonants'),
  day(17, 'The big picture first', 'One sentence on purpose, then the parts, then how data moves.', { exercise: 'describe-object', prompt: 'A database index, explained as an everyday object' }, ['SPEECH', 'presentation', 'Walk through the architecture of a system you know', 180], ['WORKPLACE', 'architecture', 8], 'word-stress'),
  day(18, 'Calm under pressure', 'Facts, impact, next step. Say "I do not know yet, I will check" without shame.', { exercise: 'instant-opinion', prompt: 'Should teams deploy on Fridays?' }, ['SPEECH', 'story', 'The most difficult bug you ever faced', 180], ['WORKPLACE', 'incident', 8], 'sentence-stress'),
  day(19, 'Disagree and stay friends', 'Agree with something real first. Then "My concern is…".', { exercise: 'instant-opinion' }, ['SPEECH', 'opinion', 'Code reviews are more valuable than automated tests', 150], ['WORKPLACE', 'disagree', 8], 'intonation'),
  day(20, 'Tell me about yourself', 'Present, past, future, in ninety seconds. No life story.', { exercise: 'think-aloud' }, ['SPEECH', 'two-minutes', 'Tell me about yourself', 120], ['INTERVIEW', 'hr', 10], 'r-l'),
  day(21, 'Explain your project', 'Say "I" for your own work. Interviewers hire you, not your team.', { exercise: 'finish-sentence', prompt: 'The hardest part of that project was…' }, ['SPEECH', 'two-minutes', 'Your most important project and your own part in it', 180], ['INTERVIEW', 'project', 10], 'tech-words'),

  day(22, 'Five minutes', 'Four small chapters. Pause between them on purpose.', { exercise: 'think-aloud', seconds: 90 }, ['SPEECH', 'five-minutes', 'A topic you know better than most people', 300], ['CONVERSATION', 'professional', 8], 'sentence-stress'),
  day(23, 'No warning', 'You will not know the question in advance. That is the point.', { exercise: 'unexpected-question' }, ['SPEECH', 'impromptu', 'Something people should talk about more', 180], ['INTERVIEW', 'behavioural', 10], 'th'),
  day(24, 'Stories people remember', 'Start in the middle of the action. End with what changed in you.', { exercise: 'instant-story' }, ['SPEECH', 'story', 'A time you solved a problem under pressure', 240], ['CONVERSATION', 'experiences', 8], 'v-w'),
  day(25, 'Present to leaders', 'Tell them the decision you need in the first thirty seconds.', { exercise: 'daily-routine', prompt: 'Explain what your team does, as if to a new director' }, ['SPEECH', 'presentation', 'Present a project you worked on to senior leadership', 360], ['WORKPLACE', 'achievements', 8], 'intonation'),
  day(26, 'Think aloud in design', 'Say the trade-off, not only the answer.', { exercise: 'instant-opinion', prompt: 'Should a small team use microservices?' }, ['SPEECH', 'two-minutes', 'Why you would, or would not, add a Redis cache', 180], ['INTERVIEW', 'system-design', 12], 'tech-words'),
  day(27, 'Talk to strangers', 'Ask, listen, add one thing about you, ask again.', { exercise: 'memory' }, ['SPEECH', 'five-minutes', 'A country or culture that interests you', 300], ['CONVERSATION', 'current-affairs', 10], 'short-long-i'),
  day(28, 'Full technical interview', 'Take two seconds, then give the headline of your answer first.', { exercise: 'unexpected-question' }, ['SPEECH', 'presentation', 'Propose moving a service to Kafka-based messaging', 300], ['INTERVIEW', 'microservices', 12], 'final-consonants'),
  day(29, 'Ten minutes', 'Opening, three chapters, closing. You have spoken for ten minutes before, just in pieces.', { exercise: 'think-aloud' }, ['SPEECH', 'ten-minutes', 'The story of your professional life', 600], ['CONVERSATION', 'opinions', 6], 'sentence-stress'),
  day(30, 'Look how far you came', 'Same task as day 1. Listen to both and hear the difference.', { exercise: 'unexpected-question' }, ['SPEECH', 'five-minutes', 'Who you are, what a normal day looks like, and how you have changed in 30 days', 300], ['CONVERSATION', 'daily-life', 10], 'intonation'),
];
