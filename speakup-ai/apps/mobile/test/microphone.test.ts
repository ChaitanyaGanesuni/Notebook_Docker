import { act, renderHook } from '@testing-library/react-native';
import { useMicrophone } from '@/voice/useMicrophone';
import { device, files, recognise } from './fakes/device';

const mount = async () => (await renderHook(() => useMicrophone())).result;
beforeEach(() => device.reset());

it('asks before opening the microphone, and switches it off afterwards', async () => {
  const mic = await mount();
  await act(() => mic.current.start({ captions: false }));
  expect(device.log.slice(0, 4)).toEqual(['ask', 'mic on', 'prepare', 'record']);
  expect(mic.current.state).toBe('recording');
  let clip: unknown;
  await act(async () => void (clip = (await mic.current.stop()).clip));
  expect(clip).toEqual({ uri: 'file:///cache/recording-1.m4a', mime: 'audio/mp4', durationMs: 4200 });
  expect(device.log.slice(-2)).toEqual(['stop', 'mic off']);
  expect(mic.current.state).toBe('idle');
});

it.each([[true, 'DENIED', /Allow it, or type/], [false, 'BLOCKED', /phone settings, or type/]])('records nothing without permission (may ask again: %s)', async (canAskAgain, code, text) => {
  device.permission = { granted: false, canAskAgain };
  const mic = await mount();
  await act(async () => {
    await expect(mic.current.start({ captions: false })).rejects.toMatchObject({ code, message: expect.stringMatching(text) });
  });
  expect(device.log).toEqual(['ask']);
  expect(mic.current.state).toBe('idle');
});

it.each([0, 1, 2, 3, 4, 5, 6])('does not leave the microphone on when cancelled while it is opening (%i steps in)', async (steps) => {
  const mic = await mount();
  await act(async () => {
    const opening = mic.current.start({ captions: false });
    for (let i = 0; i < steps; i++) await Promise.resolve();
    await mic.current.cancel();
    await opening;
  });
  expect(mic.current.state).toBe('idle');
  const last = (what: string) => device.log.lastIndexOf(what);
  expect(last('stop')).toBeGreaterThanOrEqual(last('record'));
  expect(last('mic off')).toBeGreaterThan(last('mic on'));
});

it('lets the phone’s recogniser caption and record at once', async () => {
  device.recognizer = { available: true, records: true };
  const mic = await mount();
  await act(() => mic.current.start({ captions: true }));
  expect(device.log).not.toContain('record');
  await act(async () => recognise('result', { isFinal: true, results: [{ transcript: 'I fixed the bug' }] }));
  expect(mic.current.captions).toBe('I fixed the bug');
  let heard: Awaited<ReturnType<typeof mic.current.stop>>;
  await act(async () => void (heard = await mic.current.stop()));
  expect(heard!).toMatchObject({ transcript: 'I fixed the bug', clip: { uri: 'file:///cache/heard.wav', mime: 'audio/wav' } });
  expect(files.has('file:///cache/heard.wav')).toBe(true);
});

it('keeps recording when the phone’s recogniser gives up', async () => {
  device.recognizer = { available: true, records: true };
  const mic = await mount();
  await act(() => mic.current.start({ captions: true }));
  await act(async () => recognise('error', { error: 'network' }));
  expect(device.log).toContain('record');
  let clip: unknown;
  await act(async () => void (clip = (await mic.current.stop()).clip));
  expect(clip).toMatchObject({ mime: 'audio/mp4' });
});
