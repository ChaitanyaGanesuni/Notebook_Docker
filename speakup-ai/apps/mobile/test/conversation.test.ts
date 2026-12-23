import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useConversation } from '@/features/useConversation';
import { api } from '@/lib/api';
import { updateSettings } from '@/lib/settings';
import { finished, heard, line, session } from './fakes/data';
import { device, files } from './fakes/device';
import { problem, server } from './fakes/server';

const FOOD = { mode: 'CONVERSATION', subjectKey: 'food' } as const;
const done = jest.fn();
const start = async () => (await renderHook(() => useConversation(FOOD, done))).result;
type Talk = Awaited<ReturnType<typeof start>>;
const until = (talk: Talk, phase: string) => waitFor(() => expect(talk.current.phase).toBe(phase));
const texts = (talk: Talk) => talk.current.messages.map((m) => m.text);

beforeEach(() => {
  device.reset();
  server.reset();
  api.baseUrl = 'http://home';
  updateSettings({ autoListen: true, silenceSeconds: 0, voice: 'auto', captions: false });
  server.on('POST', '/sessions', { json: session() })
    .on('DELETE', '/sessions/*', {})
    .on('POST', '/tts', { bytes: 'voice' })
    .on('POST', '/sessions/*/reply', { events: line('p1', 'Hi Asha! What did you eat?') })
    .on('POST', '/sessions/*/turns', { events: [heard('u1', 'I eat rice.'), ...line('p2', 'Nice. Who cooked it?')] })
    .on('POST', '/sessions/*/finish', { events: finished() });
});

it('speaks, listens, answers and ends with feedback', async () => {
  const talk = await start();
  await until(talk, 'listening');
  expect(server.calls('POST', /tts/)[0]!.json).toMatchObject({ text: 'Hi Asha! What did you eat?' });
  await act(() => talk.current.done());
  await until(talk, 'listening');
  expect(texts(talk)).toEqual(['Hi Asha! What did you eat?', 'I eat rice.', 'Nice. Who cooked it?']);
  const turn = server.calls('POST', /turns/)[0]!.form;
  expect(turn.audio).toBe('sound 1');
  expect(Number(turn.gapMs)).toBeLessThan(2000);
  expect(files.has('file:///cache/recording-1.m4a')).toBe(false);
  await act(() => talk.current.end());
  expect(done).toHaveBeenCalledWith(expect.objectContaining({ discarded: false }));
  expect(device.log.at(-1)).toBe('mic off');
});

it('sends the same answer again after a failure, once', async () => {
  server.on('POST', '/sessions/*/turns', { events: [{ type: 'error', code: 'STT_UNAVAILABLE', message: 'Speech recognition is down.' }] }, { events: [heard('u1', 'I eat rice.'), ...line('p2', 'Nice.')] });
  const talk = await start();
  await until(talk, 'listening');
  await act(() => talk.current.done());
  expect(talk.current).toMatchObject({ phase: 'failed', error: { message: 'Speech recognition is down.', retry: 'turn' } });
  await act(() => talk.current.retry());
  await until(talk, 'listening');
  const [first, second] = server.calls('POST', /turns/);
  expect(second!.form).toEqual(first!.form);
});

it('asks only for the reply when the answer had already arrived', async () => {
  server.on('POST', '/sessions/*/turns', { events: [heard('u1', 'I eat rice.'), { type: 'error', code: 'AI_UNAVAILABLE', message: 'The AI is down.' }] });
  const talk = await start();
  await until(talk, 'listening');
  await act(() => talk.current.done());
  expect(talk.current.error?.retry).toBe('reply');
  expect(texts(talk)).toContain('I eat rice.');
  server.on('POST', '/sessions/*/reply', { events: line('p2', 'Who cooked it?') });
  await act(() => talk.current.retry());
  await until(talk, 'listening');
  expect(server.calls('POST', /turns/)).toHaveLength(1);
  expect(texts(talk)).toEqual(['Hi Asha! What did you eat?', 'I eat rice.', 'Who cooked it?']);
});

it('lets them simply try again when nothing was heard', async () => {
  server.on('POST', '/sessions/*/turns', { events: [{ type: 'error', code: 'NO_SPEECH', message: 'I could not hear anything.' }] });
  const talk = await start();
  await until(talk, 'listening');
  await act(() => talk.current.done());
  expect(talk.current).toMatchObject({ phase: 'ready', error: { message: 'I could not hear anything.', retry: null } });
});

it('waits for a tap when no voice can be played, because the line has to be read first', async () => {
  device.canPlay = false;
  server.on('POST', '/tts', problem(503, 'TTS_UNAVAILABLE'));
  const talk = await start();
  await until(talk, 'ready');
  expect(talk.current.silent).toBe(true);
  expect(device.log).not.toContain('record');
});

it('uses the device’s voice when the server’s fails', async () => {
  server.on('POST', '/tts', problem(503, 'TTS_UNAVAILABLE'));
  const talk = await start();
  await until(talk, 'listening');
  expect(talk.current.silent).toBe(false);
});

it('explains a blocked microphone and still takes typed answers', async () => {
  device.permission = { granted: false, canAskAgain: false };
  const talk = await start();
  await until(talk, 'ready');
  expect(talk.current.error).toMatchObject({ micBlocked: true });
  await act(() => talk.current.type('  I eat rice.  '));
  await waitFor(() => expect(texts(talk)).toContain('Nice. Who cooked it?'));
  expect(server.calls('POST', /turns/)[0]!.form).toMatchObject({ text: 'I eat rice.' });
});

it('sends by itself after the chosen silence, but not before they have spoken', async () => {
  updateSettings({ silenceSeconds: 3 });
  const clock = Date.now;
  let skipped = 0;
  const now = jest.spyOn(Date, 'now').mockImplementation(() => clock() + skipped);
  device.metering = -70;
  const talk = await start();
  await until(talk, 'listening');
  await act(async () => { await new Promise((r) => setTimeout(r, 200)); skipped += 5000; await new Promise((r) => setTimeout(r, 200)); });
  expect(server.calls('POST', /turns/)).toHaveLength(0);
  device.metering = -15;
  await act(async () => void (await new Promise((r) => setTimeout(r, 500))));
  device.metering = -70;
  await act(async () => { await new Promise((r) => setTimeout(r, 200)); skipped += 5000; await new Promise((r) => setTimeout(r, 300)); });
  await waitFor(() => expect(server.calls('POST', /turns/)).toHaveLength(1));
  now.mockRestore();
});

it('stops listening when the app goes to the background', async () => {
  const listeners: ((s: string) => void)[] = [];
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, fn) => { listeners.push(fn as never); return { remove: () => undefined } as never; });
  const talk = await start();
  await until(talk, 'listening');
  await act(async () => listeners.forEach((fn) => fn('background')));
  await until(talk, 'paused');
  expect(device.log).toContain('pause');
  jest.restoreAllMocks();
});

it('removes the session when they leave without feedback', async () => {
  const talk = await start();
  await until(talk, 'listening');
  await act(() => talk.current.abandon());
  expect(server.calls('DELETE', /sessions\/s1/)).toHaveLength(1);
  expect(device.log.at(-1)).toBe('mic off');
});
