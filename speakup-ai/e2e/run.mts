/**
 * Uses the finished web app the way a learner does, in a real browser with a recorded voice as its microphone.
 * The API, the database, audio processing and timing analysis are real. The hosted AI is a scripted HTTP server,
 * unless E2E_LOCAL=true adds the built-in Whisper and Kokoro models (set MODEL_CACHE_DIR to keep them between runs).
 *
 *   npm run build:web && npm run test:e2e
 *   E2E_SHOTS=folder  saves screenshots there      E2E_WAV=file.wav  uses that recording as the microphone
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(path.join(root, 'apps/api'));
const dist = path.join(root, 'apps/mobile/dist');
if (!existsSync(path.join(dist, 'index.html'))) throw new Error('Build the web app first: npm run build:web');

type Any = any; // Playwright is not a dependency of the project, so its types are not available.
let chromium: Any;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  throw new Error('These tests need Playwright: npm install --no-save playwright && npx playwright install chromium');
}

const { default: migrate } = await import('../apps/api/test/globalSetup.ts');
const { harness, EVALUATION, SPOKEN, transcription } = await import('../apps/api/test/harness.ts');
const { chat } = await import('../apps/api/test/fakeUpstream.ts');
const { wav, voice, quiet } = await import('../apps/api/test/audio.ts');

migrate();
const local = process.env.E2E_LOCAL === 'true';
const h = await harness({ WEB_DIST: dist, PERSONAL_NAME: 'there', ...(local ? { LOCAL_STT: 'true', LOCAL_TTS: 'true', STT_ORDER: 'local', AI_TIMEOUT_MS: '60000' } : {}), ...(process.env.MODEL_CACHE_DIR ? { MODEL_CACHE_DIR: process.env.MODEL_CACHE_DIR } : {}) });
if (!local) h.deps.providers.tts.push({ id: 'test', label: 'Test voice', model: 'tone', runsOn: 'THIS_SERVER', synthesize: async () => ({ audio: wav(voice(700)), mime: 'audio/wav' }) });
const server = h.app.listen(0, '127.0.0.1');
await new Promise((r) => server.once('listening', r));
const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

const LINE = 'Hi Asha! What did you work on yesterday?';
const talk = chat(LINE, EVALUATION);
const prompts = { prompts: ['A meeting starts and nobody else has joined. What do you do?', 'Your laptop asks you a question. What is it?'] };
const aiWorks = () => {
  h.main.always('/chat/completions', (s) => (s.body.includes('speaking_prompts') ? chat('', prompts)(s) : talk(s)));
  h.main.always('/audio/transcriptions', transcription(SPOKEN));
};
aiWorks();

const work = mkdtempSync(path.join(tmpdir(), 'speakup-e2e-'));
const micFile = process.env.E2E_WAV ?? path.join(work, 'mic.wav');
if (!process.env.E2E_WAV) writeFileSync(micFile, wav(quiet(600), voice(2200), quiet(1700), voice(1600), quiet(900)));
const SPEAK_MS = process.env.E2E_WAV ? 15_000 : 5600;

const shots = process.env.E2E_SHOTS && path.resolve(root, process.env.E2E_SHOTS);
if (shots) mkdirSync(shots, { recursive: true });
const artifacts = path.join(root, 'e2e/artifacts');

const flags = ['--autoplay-policy=no-user-gesture-required'];
const browser = await chromium.launch({ args: [...flags, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${micFile}`] });
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: shots ? 2 : 1, colorScheme: 'light', acceptDownloads: true, ...(process.env.E2E_MOTION ? {} : { reducedMotion: 'reduce' }) };
const context = await browser.newContext(phone);
const page = await context.newPage();
const problems: string[] = [];
const listen = (p: Any) => p.on('pageerror', (e: Error) => problems.push(`${step}: ${e.message}`));
let step = 'start';
/** The page a failure is photographed on. */
let shown: Any = page;
listen(page);

const shot = async (name: string, p: Any = page) => shots && (await p.waitForTimeout(500), await p.screenshot({ path: path.join(shots, `${name}.png`) }));
const status = (text: RegExp, p: Any = page, timeout = 20_000) => p.getByTestId('status').filter({ hasText: text }).waitFor({ timeout });
const see = (text: string | RegExp, p: Any = page, timeout = 15_000) => p.getByText(text).filter({ visible: true }).first().waitFor({ timeout });
const button = (name: string | RegExp, p: Any = page) => p.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true }).first();
/** The button moves with the voice, so do not wait for it to hold still. */
const tapOrb = () => page.getByTestId('orb').click({ force: true });
const go = async (to: string, p: Any = page) => p.goto(url + to);
/** Feedback is split into three parts. */
const part = (name: string) => page.getByRole('radio', { name }).click();
const assert = (ok: unknown, message: string) => {
  if (!ok) throw new Error(message);
};

const began = Date.now();
if (process.env.E2E_DEBUG) page.on('request', (r: Any) => r.url().includes('/v1/') && console.log(`${((Date.now() - began) / 1000).toFixed(1)} ${r.method()} ${r.url().slice(url.length)}`)), page.on('requestfailed', (r: Any) => console.log(`${((Date.now() - began) / 1000).toFixed(1)} failed ${r.url().slice(url.length)}`));
let failed = 0;
const only = process.argv[2];
async function test(name: string, run: () => Promise<void>) {
  if (only && !new RegExp(only).test(name) && !name.startsWith('Onboarding')) return;
  step = name;
  shown = page;
  const t = Date.now();
  try {
    await run();
    console.log(`  ok    ${name} (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  } catch (err) {
    failed++;
    mkdirSync(artifacts, { recursive: true });
    await shown.screenshot({ path: path.join(artifacts, `${name.replace(/\W+/g, '-')}.png`) }).catch(() => undefined);
    console.log(`  FAIL  ${name}\n        ${(err as Error).message.split('\n').slice(0, 6).join('\n        ')}`);
  }
}

await test('Onboarding explains processing and asks before anything is recorded', async () => {
  await go('/');
  await page.getByTestId('begin').waitFor();
  await shot('00-opening');
  await page.getByTestId('begin').click();
  await page.getByTestId('agree').waitFor();
  await see('What happens to your voice');
  await shot('01-consent');
  assert((await h.db.userProfile.findFirstOrThrow()).consentAt === null, 'consent was recorded before anyone agreed');
  await go('/talk?mode=CONVERSATION&subject=food');
  await page.getByTestId('begin').click();
  await page.getByTestId('agree').waitFor();
  assert((await h.db.speakingSession.count()) === 0, 'a session began without consent');
  await page.getByLabel('What should your partner call you?').fill('Asha');
  await page.getByTestId('agree').click();
  await page.getByTestId('start-speaking').waitFor();
  await see(/^Good .*, Asha$/);
});

let firstSession = '';
await test('A spoken conversation, from the first line to feedback', async () => {
  await go('/practice');
  await button(/^Workplace English/).click();
  await button(/^Give a daily stand-up update/).click();
  await status(/speaking/);
  await see(local ? LINE : LINE);
  await status(/^Listening/, page, 40_000);
  await page.waitForTimeout(SPEAK_MS / 2);
  await shot('03-listening');
  await page.waitForTimeout(SPEAK_MS / 2);
  await tapOrb();
  await status(/speaking|Listening/, page, 60_000);
  await shot('04-reply');
  const mine = await h.db.conversationMessage.findFirstOrThrow({ where: { role: 'USER' }, include: { metrics: true } });
  assert(mine.metrics?.timingSource === 'AUDIO', 'the answer was not timed from its audio');
  assert(mine.metrics!.longPauseCount >= 1, 'the long pause in the recording was not found');
  assert(mine.metrics!.responseMs! > 100 && mine.metrics!.responseMs! < 6000, `response time ${mine.metrics!.responseMs} ms is not plausible`);
  assert(mine.audioFile === null, 'the recording was kept although the learner did not ask for that');
  await page.getByTestId('end').click();
  await page.waitForURL(/\/session\//, { timeout: 60_000 });
  firstSession = page.url().split('/').pop()!;
  await see(EVALUATION.summary);
  if (!process.env.E2E_WAV) await see('yesterday I went to the office');
  assert(!(await page.getByText('Invented by the model.').count()), 'a correction of something never said was shown');
  await shot('05-feedback');
  await part('Your speech');
  await see('Where you hesitated');
  await see(/You stopped for/);
  await shot('05-speech');
});

await test('Hesitation is part of the feedback, and typed answers work too', async () => {
  await go('/talk?mode=INTERVIEW&subject=java');
  await status(/^Listening/, page, 40_000);
  await button('Type').click();
  await page.getByLabel('Type your answer').fill('A record is an immutable data carrier, so I use it for messages between services.');
  await button('Send').click();
  await see('A record is an immutable data carrier, so I use it for messages between services.');
  await status(/^Listening/, page, 40_000);
  await button('Pause').click();
  await status(/microphone is off/);
  await button('Continue').click();
  await button('Leave').click();
  await see('End this conversation?');
  await button('Delete it').click();
  await page.waitForFunction(() => !location.pathname.startsWith('/talk'));
  assert(!(await h.db.speakingSession.count({ where: { mode: 'INTERVIEW' } })), 'the deleted conversation is still on the server');
});

await test('A solo exercise with a countdown and a fresh prompt', async () => {
  await go('/choose/THINK');
  await button(/^React to unexpected questions/).click();
  await status(/Tap and speak/);
  assert(!(await page.getByText(prompts.prompts[0]!).count()), 'the prompt was visible before the clock started');
  await tapOrb();
  await page.getByTestId('prompt').waitFor();
  await status(/Begin within|Keep going/);
  await status(/Keep going/, page, 8000);
  await page.waitForTimeout(SPEAK_MS - 1500);
  await shot('06-solo');
  await tapOrb();
  await page.waitForURL(/\/session\//, { timeout: 60_000 });
  await see('Overall');
  const s = await h.db.speakingSession.findFirstOrThrow({ where: { mode: 'THINK' } });
  assert(s.prompt && prompts.prompts.includes(s.prompt), `the prompt did not come from the AI: ${s.prompt}`);
});

await test('A recording made offline is kept and sent by itself later', async () => {
  await go('/solo?mode=SPEECH&subject=one-minute');
  await status(/Tap and speak/);
  const before = await h.db.speakingSession.count();
  await context.setOffline(true);
  await tapOrb();
  await page.waitForTimeout(SPEAK_MS);
  await tapOrb();
  await see('Saved on this device');
  await shot('07-offline');
  await button('Done').click();
  await see(/1 recording is waiting on this device/);
  await see(/server cannot be reached/);
  assert((await h.db.speakingSession.count()) === before, 'something reached the server while offline');
  await context.setOffline(false);
  for (let i = 0; i < 80 && !(await h.db.speakingSession.count({ where: { mode: 'SPEECH', status: 'COMPLETED' } })); i++) await page.waitForTimeout(300);
  assert((await h.db.speakingSession.count({ where: { mode: 'SPEECH', status: 'COMPLETED' } })) === 1, 'the recording was not sent exactly once');
  await page.getByText(/waiting on this device/).waitFor({ state: 'detached' });
});

await test('When every AI service fails, nothing said is lost', async () => {
  await go('/talk?mode=CONVERSATION&subject=travel');
  await status(/^Listening/, page, 40_000);
  h.main.always('/chat/completions', { status: 500, text: 'down' });
  h.backup.always('/chat/completions', { status: 500, text: 'down' });
  await page.waitForTimeout(SPEAK_MS);
  await tapOrb();
  await status(/Something got in the way/, page, 60_000);
  await shot('08-ai-down');
  aiWorks();
  await tapOrb();
  await status(/speaking|Listening/, page, 60_000);
  const s = await h.db.speakingSession.findFirstOrThrow({ where: { subjectKey: 'travel' }, include: { messages: true } });
  assert(s.messages.filter((m: { role: string }) => m.role === 'USER').length === 1, 'the answer was lost or stored twice');
  h.main.always('/chat/completions', { status: 500, text: 'down' });
  await page.getByTestId('end').click();
  await page.waitForURL(/\/session\//, { timeout: 60_000 });
  await see(/only what was measured in your recording/);
  aiWorks();
  await button('Ask the AI again').click();
  await see(EVALUATION.summary);
});

await test('A blocked microphone is explained and typing still works', async () => {
  const strict = await chromium.launch({ args: [...flags, '--deny-permission-prompts'] });
  const other = await (await strict.newContext({ ...phone, storageState: await context.storageState() })).newPage();
  listen(other);
  shown = other;
  await go('/talk?mode=CONVERSATION&subject=food', other);
  await see(/microphone/i, other, 40_000);
  await other.getByRole('alert').waitFor({ timeout: 40_000 });
  await shot('09-mic-blocked', other);
  await button('Type', other).click();
  await other.getByLabel('Type your answer').fill('I cooked rice and lentils last night.');
  await button('Send', other).click();
  await see('I cooked rice and lentils last night.', other);
  await strict.close();
});

await test('Pronunciation: listen, record, see which words came through', async () => {
  await go('/pronounce');
  await button(/^Intonation/).click();
  h.main.always('/audio/transcriptions', transcription('Are you ready?'));
  await tapOrb();
  await status(/Say it now/);
  await see(/Every word was recognised|Some words came across differently/, page, 40_000);
  await button('Play mine').waitFor();
  await shot('10-pronunciation');
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  h.main.always('/audio/transcriptions', transcription(SPOKEN));
  assert((await h.db.pronunciationAssessment.count()) >= 1, 'the attempt was not stored');
});

await test('Today’s lesson remembers what was done', async () => {
  await go('/lesson/1');
  await see('Just start talking');
  await shot('11-lesson');
  await button(/^Start: warm-up/).click();
  await tapOrb();
  await page.waitForTimeout(SPEAK_MS);
  await tapOrb();
  await page.waitForURL(/\/session\//, { timeout: 60_000 });
  await button('Back to today').click();
  await see('See feedback');
  await button(/^Continue: speaking challenge/).waitFor();
});

await test('Progress, plan, words, providers and history show real data', async () => {
  await go('/progress');
  await see('Time to start answering');
  await shot('12-progress');
  for (const days of ['15 days', '30 days']) {
    await page.getByRole('radio', { name: days }).click();
    await see('Minutes spoken');
  }
  await go('/plan');
  await see('Week 4: Advanced confidence');
  await shot('13-plan');
  await go('/words');
  await see(/bottleneck/i);
  await button('Add a word').click();
  await page.getByLabel('Word or phrase').fill('trade-off');
  await page.getByLabel('Meaning').fill('giving up one thing to get another');
  await button('Add').click();
  await see('trade-off');
  await go('/providers');
  await button(/^Test it now/).click();
  await see(/Answered in/);
  await shot('14-providers');
  await go('/history');
  await see('Give a daily stand-up update');
  await button('Speech').click();
  await see('Speak for 1 minute');
});

await test('Settings change the account and the device', async () => {
  await go('/settings');
  await page.getByRole('radio', { name: 'Advanced' }).click();
  await page.getByRole('radio', { name: 'Dark' }).click();
  for (let i = 0; i < 20 && (await h.db.userProfile.findFirstOrThrow()).difficulty !== 'ADVANCED'; i++) await page.waitForTimeout(100);
  assert((await h.db.userProfile.findFirstOrThrow()).difficulty === 'ADVANCED', 'the level was not saved');
  await go('/');
  await page.getByTestId('start-speaking').waitFor();
  await see('Recent sessions');
  await shot('15-home-dark');
  await go('/settings');
  await page.getByRole('radio', { name: 'Light' }).click();
  await go('/');
  await see('Recent sessions');
  await shot('02-home');
});

await test('Recordings are kept only when asked, can be played, and can be deleted', async () => {
  await go('/privacy');
  await page.getByRole('switch', { name: 'Keep my recordings' }).click();
  await see('Delete each one after');
  await go('/solo?mode=THINK&subject=think-aloud');
  await status(/Tap and speak/);
  await tapOrb();
  await page.waitForTimeout(SPEAK_MS);
  await tapOrb();
  await page.waitForURL(/\/session\//, { timeout: 60_000 });
  await part('Your speech');
  await button('Transcript').click();
  await button('Play my recording').click();
  await button('Stop').waitFor();
  await button('Delete the recordings').click();
  await button('Delete recordings').click();
  await page.getByText('Delete the recordings').waitFor({ state: 'detached' });
  assert(!(await h.db.conversationMessage.count({ where: { audioFile: { not: null } } })), 'a recording is still stored');
});

await test('History can be exported, transcripts deleted, and everything erased', async () => {
  await go('/privacy');
  const [file] = await Promise.all([page.waitForEvent('download'), button(/^Export everything/).click()]);
  const text = readFileSync(await file.path(), 'utf8');
  assert(JSON.parse(text).sessions.length >= 5, 'the export is missing sessions');
  await button(/^Delete all transcripts/).click();
  await button('Cancel').click();
  assert((await h.db.conversationMessage.count()) > 0, 'cancelling still deleted transcripts');
  await button(/^Delete all transcripts/).click();
  await button('Delete transcripts').click();
  await see(/Transcripts of \d+ sessions deleted/);
  assert(!(await h.db.conversationMessage.count({ where: { text: { not: '' } } })), 'some words are still stored');
  await go(`/session/${firstSession}`);
  await part('Scores');
  await see('Grammar');
  await go('/privacy');
  await button(/^Delete everything/).click();
  await page.getByRole('button', { name: 'Delete everything', exact: true }).last().click();
  await page.getByTestId('begin').waitFor();
  assert(!(await h.db.speakingSession.count()), 'sessions survived the deletion');
});

if (shots) {
  await test('Wide screen', async () => {
    const wide = await (await browser.newContext({ viewport: { width: 1280, height: 860 }, deviceScaleFactor: 2 })).newPage();
    await go('/', wide);
    await wide.getByTestId('begin').or(wide.getByTestId('start-speaking')).first().waitFor();
    if (await wide.getByTestId('begin').count()) {
      await wide.getByTestId('begin').click();
      await wide.getByTestId('agree').click();
    }
    await wide.getByTestId('start-speaking').waitFor();
    await shot('16-wide', wide);
  });
}

if (problems.length) {
  failed++;
  console.log(`  FAIL  Errors in the page:\n        ${problems.join('\n        ')}`);
}
await browser.close();
server.closeAllConnections();
server.close();
await h.close();
console.log(failed ? `\n${failed} failed` : '\nAll passed');
process.exit(failed ? 1 : 0);
