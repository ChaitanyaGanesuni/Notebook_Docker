import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import Home from '@/app/(tabs)/index';
import Privacy from '@/app/privacy';
import Solo from '@/app/solo';
import Start from '@/app/start';
import Talk from '@/app/talk';
import { localStore } from '@/lib/localStore';
import { freshPhone, show } from './fakes/app';
import { finished, heard, line, ME, session } from './fakes/data';
import { device } from './fakes/device';
import { problem, server } from './fakes/server';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({ useRouter: () => mockRouter, useLocalSearchParams: () => mockParams, useFocusEffect: () => undefined }));

const press = async (name: string | RegExp) => fireEvent.press(await screen.findByRole('button', { name }));
beforeEach(() => freshPhone());

describe('Before the first recording', () => {
  it('says where voice and words go, and records consent only when they agree', async () => {
    server.on('GET', '/me', { json: { ...ME, profile: { ...ME.profile, displayName: 'there', consentAt: null } } });
    await show(<Start />);
    await press('Begin');
    await screen.findByText('Whisper on this server. It does not leave your server.');
    await screen.findByText('Sent to Groq.');
    expect(server.calls('PATCH', /me/).some((c) => c.json?.consent)).toBe(false);
    await fireEvent.changeText(screen.getByLabelText('What should your partner call you?'), 'Asha');
    await press('Agree and start');
    await waitFor(() => expect(server.calls('PATCH', /me/).at(-1)!.json).toMatchObject({ consent: true, displayName: 'Asha', storeAudio: false }));
    expect(device.log).toEqual([]);
  });
});

describe('A conversation', () => {
  beforeEach(() => {
    mockParams = { mode: 'CONVERSATION', subject: 'food' };
    server.on('POST', '/sessions', { json: session() }).on('POST', '/tts', { bytes: 'voice' }).on('POST', '/sessions/*/reply', { events: line('p1', 'What did you eat?') })
      .on('POST', '/sessions/*/turns', { events: [heard('u1', 'I eat rice.'), ...line('p2', 'Who cooked it?')] }).on('DELETE', '/sessions/*', {})
      .on('POST', '/sessions/*/finish', { events: finished({ session: { id: 's1' } as never }) });
  });

  it('shows what both sides said and opens the feedback at the end', async () => {
    await show(<Talk />);
    await screen.findByText(/^Listening\. Tap/);
    await press('Finish my answer');
    await screen.findByText('I eat rice.');
    await screen.findByText('Who cooked it?');
    await press('End');
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/session/s1'));
  });

  it('asks before throwing away what they said', async () => {
    await show(<Talk />);
    await screen.findByText(/^Listening\. Tap/);
    await press('Finish my answer');
    await screen.findByText('I eat rice.');
    await press('Leave');
    await screen.findByText('End this conversation?');
    await press('Keep talking');
    expect(server.calls('DELETE', /sessions/)).toHaveLength(0);
    await press('Leave');
    await press('Delete it');
    await waitFor(() => expect(server.calls('DELETE', /sessions/)).toHaveLength(1));
  });

  it('leads to the phone’s settings when the microphone is turned off', async () => {
    const open = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    device.permission = { granted: false, canAskAgain: false };
    await show(<Talk />);
    await screen.findByText(/turned off for SpeakUp/);
    await press('Open settings');
    expect(open).toHaveBeenCalled();
  });
});

describe('A solo exercise', () => {
  it('keeps the answer when the server cannot be reached', async () => {
    mockParams = { mode: 'SPEECH', subject: 'one-minute' };
    await show(<Solo />);
    await screen.findByText(/Tap and speak/);
    server.offline = true;
    await fireEvent.press(screen.getByTestId('orb'));
    await screen.findByText(/Keep going|Begin within/);
    await fireEvent.press(screen.getByTestId('orb'));
    await screen.findByText('Saved on this device');
    expect(await localStore.pending(ME.id)).toHaveLength(1);
  });
});

describe('Home', () => {
  it('offers solo practice instead of a conversation when no AI is set up', async () => {
    server.on('GET', '/providers', { json: { available: { llm: [], stt: [], tts: [], pronunciation: [] }, selected: {} } }).on('GET', '/dashboard?days=7', problem(500, 'INTERNAL', 'Broken'));
    await show(<Home />);
    await waitFor(async () => {
      await fireEvent.press(screen.getByTestId('start-speaking'));
      expect(mockRouter.push).toHaveBeenLastCalledWith('/solo?mode=THINK&subject=think-aloud');
    });
  });
});

describe('Privacy', () => {
  it('deletes only after a second yes', async () => {
    server.on('DELETE', '/privacy/transcripts', { json: { deleted: 2 } });
    await show(<Privacy />);
    await press(/^Delete all transcripts/);
    await press('Cancel');
    expect(server.calls('DELETE', /./)).toHaveLength(0);
    await press(/^Delete all transcripts/);
    await press('Delete transcripts');
    await screen.findByText('Transcripts of 2 sessions deleted.');
  });

  it('says so when deleting did not work', async () => {
    server.on('DELETE', '/privacy/audio', problem(500, 'INTERNAL', 'The disk is not answering.'));
    await show(<Privacy />);
    await press(/^Delete all recordings/);
    await press('Delete recordings');
    await screen.findByText('The disk is not answering.');
  });
});
