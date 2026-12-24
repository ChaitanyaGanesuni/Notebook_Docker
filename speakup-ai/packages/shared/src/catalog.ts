import type { SessionMode } from './types';

export interface Topic {
  key: string;
  title: string;
  blurb: string;
  /** Given to the AI partner as direction, not as a script. */
  angle: string;
  /** Offered on the home screen. The partner opens with the chosen one and takes it from there. */
  questions: readonly string[];
}

export const TOPICS: readonly Topic[] = [
  { key: 'daily-life', title: 'Daily life', blurb: 'Your day, habits and small moments', angle: 'their day today, routines, small annoyances and small pleasures', questions: ['What was the best small moment of your day?', 'What did you do before work this morning?', 'Which habit would you like to stop?'] },
  { key: 'friends', title: 'Friends and relationships', blurb: 'People who matter to you', angle: 'friends, family, how they met people, what makes a good friend', questions: ['Who made you laugh most recently?', 'How did you meet your oldest friend?', 'What makes someone a good friend?'] },
  { key: 'travel', title: 'Travel', blurb: 'Places you have been or dream about', angle: 'a trip they remember, travel mishaps, where they would go next and why', questions: ['Which trip would you happily repeat?', 'What went wrong the last time you travelled?', 'Where would you go tomorrow if you could?'] },
  { key: 'food', title: 'Food', blurb: 'Cooking, restaurants, childhood dishes', angle: 'favourite dishes, how something is cooked, a memorable meal', questions: ['What’s the best thing you ate this week?', 'Which dish reminds you of childhood?', 'What can you cook without a recipe?'] },
  { key: 'technology', title: 'Technology', blurb: 'Tools, trends and what they change', angle: 'tools they use, AI at work, technology they like or distrust', questions: ['Which tool could you not work without?', 'What technology do you not trust?', 'How has AI changed your working day?'] },
  { key: 'current-affairs', title: 'Current affairs', blurb: 'What people around you are discussing', angle: 'an issue people around them are talking about; ask them to explain it, never claim to know recent news yourself', questions: ['What is everyone around you talking about?', 'What would you change about your city?', 'Which problem needs more attention?'] },
  { key: 'workplace', title: 'Workplace situations', blurb: 'Colleagues, feedback, busy weeks', angle: 'their team, a tricky colleague situation, giving and receiving feedback', questions: ['What made this week busy?', 'How do you give someone difficult feedback?', 'What does a good team do differently?'] },
  { key: 'experiences', title: 'Personal experiences', blurb: 'Stories only you can tell', angle: 'a challenge they overcame, a proud moment, a mistake they learned from', questions: ['When were you last proud of yourself?', 'Which mistake taught you the most?', 'What was harder than you expected?'] },
  { key: 'opinions', title: 'Opinions and debates', blurb: 'Take a side and defend it', angle: 'a debatable question such as remote work or social media; politely take the other side so they must defend their view', questions: ['Is working from home really better?', 'Should children have phones?', 'Is it better to be early or perfect?'] },
  { key: 'professional', title: 'Professional discussions', blurb: 'Career, projects and decisions', angle: 'career decisions, projects, how they make technical trade-offs, where their field is heading', questions: ['Which decision changed your career?', 'What are you building at the moment?', 'Where will your job be in five years?'] },
];

export interface Scenario {
  key: string;
  title: string;
  blurb: string;
  partner: string;
  /** Situation and behaviour for the AI character. */
  setup: string;
  /** Shown to the learner before the session. */
  goal: string;
}

export const WORKPLACE_SCENARIOS: readonly Scenario[] = [
  { key: 'issue-to-manager', title: 'Explain a technical issue to your manager', blurb: 'Kafka lag is delaying customer orders', partner: 'Priya, Engineering Manager',
    setup: 'You are Priya, an engineering manager who is not deep in the code. Kafka consumer lag is delaying order updates and customers are asking. You want plain language: what is broken, who is affected, when it will be fixed. If the explanation gets too technical, say you did not follow and ask for it simply.',
    goal: 'Make a non-specialist understand the problem, the impact and your plan.' },
  { key: 'standup', title: 'Give a daily stand-up update', blurb: 'Yesterday, today, blockers', partner: 'Marcus, Scrum Lead',
    setup: 'You are Marcus, a friendly scrum lead running a short stand-up. Ask for the update, then follow up on something specific they mention: a blocker, a dependency, or a vague word such as "almost done".',
    goal: 'Give a clear update in under a minute, then handle follow-up questions.' },
  { key: 'architecture', title: 'Explain your project architecture', blurb: 'Walk a new joiner through the system', partner: 'Elena, new Backend Engineer',
    setup: 'You are Elena, an experienced engineer who joined this week. Ask them to walk you through their system: services, how data moves, why they chose things like Spring Boot, Kafka or Redis. Ask one curious question at a time about what they just said.',
    goal: 'Give the big picture first, then the details.' },
  { key: 'incident', title: 'Discuss a production incident', blurb: 'The API is returning 500s', partner: 'Tom, Incident Commander',
    setup: 'You are Tom, running a live incident call. An API returns 500 errors for some users and a deployment went out an hour ago. Stay calm and direct. Ask what they see, what they have ruled out, and what they will try next.',
    goal: 'Report facts, separate them from guesses, and state the next step.' },
  { key: 'international', title: 'Work with an international colleague', blurb: 'A Salesforce and Agentforce hand-over', partner: 'Sofia, Solutions Architect in Madrid',
    setup: 'You are Sofia, a solutions architect in Madrid taking over a Salesforce integration that uses Agentforce. You are warm, make a little small talk first, and check your understanding. Ask about how the APIs connect, limits, and who to contact.',
    goal: 'Build rapport and hand the work over clearly.' },
  { key: 'asking-questions', title: 'Ask technical questions', blurb: 'Get what you need from a busy expert', partner: 'David, Database Specialist',
    setup: 'You are David, a busy database specialist. The learner needs your help with a slow query or a schema decision. Answer only what they ask, briefly. If a question is vague, ask what exactly they mean. Let them lead.',
    goal: 'Ask precise questions and confirm what you heard.' },
  { key: 'delay', title: 'Explain a delay', blurb: 'The release will slip by a week', partner: 'Rachel, Product Manager',
    setup: 'You are Rachel, a product manager who promised a date to a client. The learner must tell you the release is late. You are disappointed but fair. Ask why, why you are hearing it only now, and what can still ship on time.',
    goal: 'Own the delay, explain it without excuses, and offer options.' },
  { key: 'achievements', title: 'Present your achievements', blurb: 'Your performance review conversation', partner: 'Anil, Director of Engineering',
    setup: 'You are Anil, a director holding a review conversation. Ask what they are proud of, then probe for their own part, the numbers, and the result for the business. If they say "we" a lot, ask what they did personally.',
    goal: 'Describe your own impact with confidence and evidence.' },
  { key: 'disagree', title: 'Disagree professionally', blurb: 'Your colleague wants to skip tests', partner: 'Jake, Senior Developer',
    setup: 'You are Jake, a confident senior developer who wants to rewrite a stable service as microservices and skip integration tests to save time. Defend your view with reasonable arguments. Give some ground only if they make a good point politely.',
    goal: 'Say no clearly, give reasons, and keep the relationship.' },
  { key: 'tech-discussion', title: 'Join a technical discussion', blurb: 'Redis cache or database tuning?', partner: 'Mei, Staff Engineer',
    setup: 'You are Mei, a staff engineer leading a design discussion on whether to add a Redis cache or fix the database first. Ask for their opinion, compare trade-offs, and invite them to think aloud.',
    goal: 'Offer an opinion, compare options and respond to other views.' },
];

export interface InterviewType {
  key: string;
  title: string;
  blurb: string;
  interviewer: string;
  brief: string;
}

export const INTERVIEWS: readonly InterviewType[] = [
  { key: 'hr', title: 'HR interview', blurb: 'Introduction, motivation, expectations', interviewer: 'an HR partner', brief: 'introduction, reasons for changing jobs, strengths, salary and notice period, questions for the company' },
  { key: 'java', title: 'Java interview', blurb: 'Core Java, concurrency, JVM', interviewer: 'a senior Java engineer', brief: 'collections, concurrency, memory and garbage collection, streams, exceptions, recent language features' },
  { key: 'spring-boot', title: 'Spring Boot interview', blurb: 'APIs, data, configuration, security', interviewer: 'a backend lead', brief: 'dependency injection, auto-configuration, REST design, transactions, Spring Data, security, testing' },
  { key: 'microservices', title: 'Microservices interview', blurb: 'Boundaries, messaging, resilience', interviewer: 'a platform architect', brief: 'service boundaries, Kafka messaging, consistency and sagas, resilience, tracing, deployment' },
  { key: 'system-design', title: 'System design interview', blurb: 'Design something and defend it', interviewer: 'a principal engineer', brief: 'one design problem for the whole interview: requirements, high-level design, data, scaling, bottlenecks and trade-offs' },
  { key: 'behavioural', title: 'Behavioural interview', blurb: 'Conflict, ownership, failure', interviewer: 'an engineering manager', brief: 'specific past situations: conflict, failure, ownership, tight deadlines; push for situation, action and result' },
  { key: 'project', title: 'Project explanation round', blurb: 'Your project, end to end', interviewer: 'a technical lead', brief: 'one project they worked on: purpose, architecture, their own part, the hardest problem, what they would change' },
  { key: 'managerial', title: 'Managerial discussion', blurb: 'Priorities, people, delivery', interviewer: 'a hiring manager', brief: 'priorities, working with stakeholders, mentoring, estimation, handling pressure, career direction' },
];

export type ThinkKind =
  | 'describe-scene' | 'explain-doing' | 'think-aloud' | 'describe-object' | 'daily-routine'
  | 'unexpected-question' | 'finish-sentence' | 'instant-opinion' | 'memory' | 'instant-story';

export interface SoloExercise {
  key: string;
  title: string;
  blurb: string;
  instruction: string;
  seconds: number;
  prompts: readonly string[];
}

/** Prompts here are the offline set. When an AI model is connected, fresh prompts are generated and these are only the fallback. */
export const THINK_EXERCISES: readonly (SoloExercise & { key: ThinkKind })[] = [
  { key: 'describe-scene', title: 'Describe what you see', blurb: 'Names, positions, actions', instruction: 'Say what you see. Start with the biggest thing, then add details.', seconds: 60,
    prompts: ['SCENE:park', 'SCENE:office', 'SCENE:station', 'Look around the room you are in. Describe it to someone who has never been there.', 'Look out of the nearest window. Describe everything that is moving.'] },
  { key: 'explain-doing', title: 'Explain what you are doing', blurb: 'Talk while you act', instruction: 'Do a small task now and say each step as you do it.', seconds: 60,
    prompts: ['Tidy the things in front of you and say each step aloud.', 'Make a drink, or pretend to, and explain each step.', 'Open an app on your phone and explain what you are doing and why.', 'Stretch your arms, neck and back, and describe each movement.'] },
  { key: 'think-aloud', title: 'Think aloud', blurb: '60 seconds without stopping', instruction: 'Say whatever is in your head, in English. It does not need to make sense.', seconds: 60,
    prompts: ['What is on your mind right now?', 'What do you still need to finish this week, and how do you feel about it?', 'Plan tomorrow aloud, from waking up to going to bed.', 'What would make today a good day?'] },
  { key: 'describe-object', title: 'Describe a random object', blurb: 'Work around missing words', instruction: 'Describe it without naming it: size, material, use, and who needs it.', seconds: 45,
    prompts: ['An umbrella', 'A pressure cooker', 'A keyboard', 'A traffic light', 'A backpack', 'A ceiling fan', 'A pair of glasses', 'A door lock', 'A bicycle'] },
  { key: 'daily-routine', title: 'Explain your daily routine', blurb: 'Sequence and habits', instruction: 'Speak as if a new friend asked you.', seconds: 60,
    prompts: ['Walk me through a normal workday from the moment you wake up.', 'How is your weekend different from your weekdays?', 'What do you do in the first hour after work?', 'Which part of your routine would you change, and why?'] },
  { key: 'unexpected-question', title: 'React to unexpected questions', blurb: 'Answer before you translate', instruction: 'Start speaking before the timer ends. Any honest answer is good.', seconds: 30,
    prompts: ['If you could not use the internet for a month, what would be hardest?', 'What is something everyone likes but you do not?', 'You find a wallet full of cash. What do you do?', 'Which job would you be terrible at?', 'What would you teach if you had to teach a class tomorrow?', 'What was the last thing that made you laugh?', 'If your phone could talk, what would it say about you?'] },
  { key: 'finish-sentence', title: 'Complete unfinished sentences', blurb: 'Build the ending on the fly', instruction: 'Read the start aloud, finish it, then add two more sentences.', seconds: 30,
    prompts: ['The hardest part of my job is…', 'If I had one extra hour every day, I would…', 'People often misunderstand me when…', 'I changed my mind about…', 'The best advice I ever got was…', 'What I enjoy most about coding is…', 'I would never have guessed that…'] },
  { key: 'instant-opinion', title: 'Give your opinion immediately', blurb: 'Position first, reasons next', instruction: 'Say your view in the first sentence, then give two reasons.', seconds: 45,
    prompts: ['Should meetings be limited to 30 minutes?', 'Is working from home better than the office?', 'Should children have smartphones?', 'Is it better to be a specialist or a generalist?', 'Will AI make developers better or lazier?', 'Should everyone learn to cook?'] },
  { key: 'memory', title: 'Describe a memory', blurb: 'Past tense without panic', instruction: 'Say where you were, who was there, what happened, and how it felt.', seconds: 60,
    prompts: ['Your first day at a job', 'A journey that did not go to plan', 'A teacher you still remember', 'A day you felt very proud', 'A festival from your childhood', 'The first time you built something that worked'] },
  { key: 'instant-story', title: 'Tell a story without preparation', blurb: 'Beginning, middle, end', instruction: 'Begin now. Give someone a problem, make it worse, then solve it.', seconds: 90,
    prompts: ['A developer deploys on Friday evening and the phone rings.', 'Someone opens the wrong door at a hotel.', 'A taxi driver finds a letter on the back seat.', 'The lights go out during an important presentation.', 'A child finds a key that opens nothing at home.'] },
];

export const SPEECH_EXERCISES: readonly SoloExercise[] = [
  { key: 'one-minute', title: 'Speak for 1 minute', blurb: 'Level 1', instruction: 'Keep going until the ring closes. If you get stuck, say what you are stuck on.', seconds: 60,
    prompts: ['Something you learned recently', 'A person who influenced you', 'A small habit that helps you', 'The place where you live'] },
  { key: 'impromptu', title: 'Explain a topic without preparation', blurb: 'Level 2', instruction: 'Say what it is, why it matters, and give one example.', seconds: 90,
    prompts: ['What an API is, to someone who has never written code', 'Why sleep matters', 'How online payments work', 'What makes a good team', 'Why some projects fail'] },
  { key: 'two-minutes', title: 'Speak for 2 minutes', blurb: 'Level 3', instruction: 'Use three parts: what, why, and what next.', seconds: 120,
    prompts: ['A decision that changed your direction', 'A tool you could not work without', 'Something you would like to change about your city', 'How your work has changed in the last few years'] },
  { key: 'opinion', title: 'Present an opinion', blurb: 'Level 4', instruction: 'State your view, give two reasons, answer one objection, then conclude.', seconds: 150,
    prompts: ['Code reviews are more valuable than automated tests', 'Universities should teach communication to engineers', 'Remote teams can be stronger than office teams', 'Failure teaches more than success'] },
  { key: 'story', title: 'Tell a story', blurb: 'Level 5', instruction: 'Beginning: who and where. Middle: the problem. End: what changed.', seconds: 180,
    prompts: ['A time you solved a problem under pressure', 'A misunderstanding that taught you something', 'The most difficult bug you ever faced', 'A time a stranger helped you'] },
  { key: 'five-minutes', title: 'Speak for 5 minutes', blurb: 'Level 6', instruction: 'Plan four short sections in your head. Pause between them and breathe.', seconds: 300,
    prompts: ['Your career so far, and where it is going', 'A topic you know better than most people', 'How you would improve your team', 'A country or culture that interests you'] },
  { key: 'presentation', title: 'Give a professional presentation', blurb: 'Level 7', instruction: 'Greet the audience, give the agenda, make three points, then invite questions.', seconds: 420,
    prompts: ['Present a project you worked on to senior leadership', 'Propose moving a service to Kafka-based messaging', 'Present the lessons from a production incident', 'Introduce Agentforce to a customer who has never seen it'] },
  { key: 'ten-minutes', title: 'Speak for 10 minutes', blurb: 'Level 8', instruction: 'Treat it as a talk: opening, three chapters with examples, closing.', seconds: 600,
    prompts: ['Teach a beginner how a modern web application works', 'The story of your professional life', 'What the next ten years of technology could look like', 'Everything you would tell yourself at twenty'] },
];

export const findTopic = (key: string) => TOPICS.find((t) => t.key === key);
export const findScenario = (key: string) => WORKPLACE_SCENARIOS.find((s) => s.key === key);
export const findInterview = (key: string) => INTERVIEWS.find((i) => i.key === key);
export const findSoloExercise = (key: string): SoloExercise | undefined =>
  THINK_EXERCISES.find((e) => e.key === key) ?? SPEECH_EXERCISES.find((e) => e.key === key);

export function isKnownSubject(mode: SessionMode, key: string): boolean {
  switch (mode) {
    case 'CONVERSATION': return !!findTopic(key);
    case 'WORKPLACE': return !!findScenario(key);
    case 'INTERVIEW': return !!findInterview(key);
    case 'THINK': return THINK_EXERCISES.some((e) => e.key === key);
    case 'SPEECH': return SPEECH_EXERCISES.some((e) => e.key === key);
  }
}

export function subjectTitle(mode: SessionMode, key: string): string {
  return (
    (mode === 'CONVERSATION' ? findTopic(key)?.title : mode === 'WORKPLACE' ? findScenario(key)?.title : mode === 'INTERVIEW' ? findInterview(key)?.title : findSoloExercise(key)?.title) ?? key
  );
}
