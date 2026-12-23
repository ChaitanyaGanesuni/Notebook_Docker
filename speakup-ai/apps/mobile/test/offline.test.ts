import { sendWaiting, submitSolo, syncNow } from '@/features/solo';
import { api, isOffline } from '@/lib/api';
import { localStore } from '@/lib/localStore';
import type { PendingRecording } from '@/lib/localStore.types';
import { finished, heard, session } from './fakes/data';
import { device, files } from './fakes/device';
import { problem, server } from './fakes/server';

const item = (id: string, over: Partial<PendingRecording> = {}): PendingRecording => ({ id, owner: 'learner-1', createdAt: `2026-01-0${id.slice(-1)}T10:00:00.000Z`, mode: 'SPEECH', subjectKey: 'one-minute', prompt: 'Your best day', targetSeconds: 60, gapMs: 1200, mime: 'audio/mp4', ...over });
const record = async (id: string, over?: Partial<PendingRecording>) => {
  const uri = `file:///cache/${id}.m4a`;
  files.set(uri, `sound of ${id}`);
  await localStore.addPending(item(id, over), { uri, mime: 'audio/mp4', durationMs: 4000 });
  // The system may empty the cache at any time.
  files.delete(uri);
};

beforeEach(async () => {
  for (const owner of ['learner-1', 'learner-2']) for (const i of await localStore.pending(owner)) await localStore.removePending(i.id);
  device.reset();
  server.reset();
  api.baseUrl = 'http://home';
  server.on('POST', '/sessions', { json: session({ mode: 'SPEECH' }) }).on('POST', '/sessions/*/turns', { events: [heard('m1', 'It was a good day.')] }).on('POST', '/sessions/*/finish', { events: finished() });
});

it('keeps recordings on the phone and sends them in order, then removes the files', async () => {
  await record('r2');
  await record('r1');
  expect(await sendWaiting('learner-1')).toEqual({ sent: 2, left: 0 });
  expect(server.calls('POST', /turns$/).map((c) => c.form.audio)).toEqual(['sound of r1', 'sound of r2']);
  expect(server.calls('POST', /finish$/)[0]!.json).toEqual({ endedAt: '2026-01-01T10:00:00.000Z' });
  expect([...files.keys()]).toEqual([]);
});

it('keeps everything while the server cannot be reached', async () => {
  await record('r1');
  server.offline = true;
  expect(await sendWaiting('learner-1')).toEqual({ sent: 0, left: 1 });
  expect(files.size).toBe(1);
});

it('repeats an interrupted upload with the same ids, so nothing is stored twice', async () => {
  await record('r1');
  server.on('POST', '/sessions/*/turns', { events: [], cut: true }, { events: [heard('m1', 'It was a good day.')] });
  expect((await sendWaiting('learner-1')).left).toBe(1);
  expect((await sendWaiting('learner-1')).left).toBe(0);
  expect(server.calls('POST', /^\/sessions$/).map((c) => c.json!.clientId)).toEqual(['r1', 'r1']);
  expect(server.calls('POST', /turns$/).map((c) => c.form.clientId)).toEqual(['r1-1', 'r1-1']);
});

it('drops a recording without speech and closes its empty session', async () => {
  await record('r1');
  server.on('POST', '/sessions/*/turns', { events: [{ type: 'error', code: 'NO_SPEECH', message: 'No speech' }] });
  expect(await sendWaiting('learner-1')).toEqual({ sent: 0, left: 0 });
  expect(server.calls('POST', /finish$/)).toHaveLength(1);
});

it('keeps a recording when the server itself has a problem', async () => {
  await record('r1');
  server.on('POST', '/sessions/*/turns', { events: [{ type: 'error', code: 'STT_UNAVAILABLE', message: 'down' }] });
  expect(await sendWaiting('learner-1')).toEqual({ sent: 0, left: 1 });
});

it('never sends another learner’s recordings', async () => {
  await record('r1', { owner: 'learner-2' });
  expect(await sendWaiting('learner-1')).toEqual({ sent: 0, left: 0 });
  expect(await localStore.pending('learner-2')).toHaveLength(1);
});

it('sends once when two triggers arrive together', async () => {
  await record('r1');
  expect(await Promise.all([syncNow('learner-1'), syncNow('learner-1')])).toEqual([1, 1]);
  expect(server.calls('POST', /turns$/)).toHaveLength(1);
});

it('picks up feedback again when the connection drops while it is being written', async () => {
  server.on('POST', '/sessions/*/finish', { events: [{ type: 'stage', stage: 'EVALUATING' }], cut: true }, { events: finished() });
  const stages: string[] = [];
  expect((await submitSolo(item('r1'), null, (s) => stages.push(s))).discarded).toBe(false);
  expect(stages).toEqual(['SENDING', 'EVALUATING', 'MEASURING']);
});

it('tells a lost server apart from a server that refuses', async () => {
  server.on('GET', '/plan', problem(500, 'INTERNAL', 'Broken'));
  await expect(api.get('/plan')).rejects.toMatchObject({ code: 'INTERNAL', message: 'Broken' });
  expect(api.isReachable()).toBe(true);
  server.offline = true;
  await api.get('/plan').catch((e: unknown) => expect(isOffline(e)).toBe(true));
  expect(api.isReachable()).toBe(false);
});
