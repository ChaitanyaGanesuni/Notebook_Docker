import type { LessonDto } from '@speakup/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { quiet, voice, wav } from './audio';
import { chat } from './fakeUpstream';
import { Client, EVALUATION, harness, SPOKEN, transcription, type Harness } from './harness';

let h: Harness;
let c: Client;
const spoken = () => wav(quiet(300), voice(3000), quiet(700), voice(3500));

beforeAll(async () => {
  h = await harness();
});
afterAll(() => h.close());
beforeEach(async () => {
  await h.db.user.deleteMany();
  h.main.reset();
  h.main.always('/chat/completions', chat('And then?', EVALUATION));
  h.main.always('/audio/transcriptions', transcription(SPOKEN));
  c = await Client.personal(h.app);
});

async function speak(l: LessonDto, activity: 'WARMUP' | 'CHALLENGE' | 'CONVERSATION') {
  const a = l.content.activities.find((x) => x.kind === activity)!;
  const s = await c.start({ mode: a.mode!, subjectKey: a.subjectKey!, prompt: 'Anything', lessonDay: l.day, activity });
  await c.turn(s.id, {}, spoken());
  return c.finish(s.id);
}

describe('the 30-day plan', () => {
  it('completes a day only after all four activities, then scores it, sets a target and opens the next', async () => {
    const today = (await c.get('/plan/today').expect(200)).body as LessonDto;
    expect(today.day).toBe(1);
    await c.get('/plan/days/2').expect(409);
    await speak(today, 'WARMUP');
    await speak(today, 'CHALLENGE');
    expect((await speak(today, 'CONVERSATION')).lesson).toMatchObject({ completed: false });

    h.main.always('/audio/transcriptions', transcription('I think about three things'));
    for (let i = 0; i < 3; i++) await c.upload('/pronunciation/assess', { text: 'I *think* about *three* things.', setKey: 'th', lessonDay: '1' }, spoken()).expect(200);

    const done = (await c.get('/plan/days/1')).body as LessonDto;
    expect(done).toMatchObject({ status: 'COMPLETED', done: { WARMUP: true, CHALLENGE: true, CONVERSATION: true, PRONUNCIATION: true } });
    expect(done.score).toBeGreaterThan(0);
    expect(done.improvementTarget!.text.length).toBeGreaterThan(10);
    const next = (await c.get('/plan/today')).body as LessonDto;
    expect(next.day).toBe(2);
    expect(next.carriedTarget).toBe(done.improvementTarget!.text);
    expect((await c.get('/plan')).body.days.slice(0, 3).map((d: { status: string }) => d.status)).toEqual(['COMPLETED', 'IN_PROGRESS', 'LOCKED']);
    expect((await c.get('/dashboard')).body.plan).toMatchObject({ day: 2, completedDays: 1 });
  });

  it('does not count a very short answer towards the day', async () => {
    const today = (await c.get('/plan/today')).body as LessonDto;
    h.main.always('/audio/transcriptions', transcription('I do not know'));
    const r = await speak(today, 'WARMUP');
    expect(r.changes.join(' ')).toContain('Too short to count');
    expect((await c.get('/plan/today')).body.done.WARMUP).toBe(false);
  });

  it('starts again from day one and keeps the history', async () => {
    const today = (await c.get('/plan/today')).body as LessonDto;
    await speak(today, 'WARMUP');
    expect((await c.post('/plan/restart').expect(200)).body.currentDay).toBe(1);
    expect((await c.get('/plan/today')).body.done.WARMUP).toBe(false);
    expect((await c.get('/sessions')).body.items).toHaveLength(1);
  });
});
