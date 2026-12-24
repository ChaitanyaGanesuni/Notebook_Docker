import type { ProviderDto, ProviderSettingsDto } from '@speakup/shared';
import { Platform } from 'react-native';
import { useProviders } from '@/lib/queries';
import { useSettings } from '@/lib/settings';
import { List, Row, type IconName } from '@/ui';

const where = (list: ProviderDto[], none: string) => {
  if (!list.length) return none;
  const main = list[0]!;
  const others = list.slice(1).map((p) => p.label);
  return `${main.runsOn === 'THIS_SERVER' ? `${main.label}. It does not leave your server.` : `Sent to ${main.label}.`}${others.length ? ` If that fails: ${others.join(', ')}.` : ''}`;
};

/** Says, for this server and these settings, where a learner's voice and words go. */
export function WhoProcesses({ providers }: { providers?: ProviderSettingsDto }) {
  const own = useProviders().data;
  const { captions, voice } = useSettings();
  const p = (providers ?? own)?.available;
  const device = Platform.OS === 'web' ? 'your browser' : 'your phone';
  const rows: { icon: IconName; title: string; detail: string }[] = [
    { icon: 'microphone', title: 'Your recording, to write down your words', detail: p ? where(p.stt, `No service set up on the server. ${Platform.OS === 'web' ? 'Your browser' : 'Your phone'} writes down your words.`) : 'Checking…' },
    { icon: 'chat-circle-dots', title: 'Your words, for replies and feedback', detail: p ? where(p.llm, 'No AI model is set up, so nothing is sent.') : 'Checking…' },
    { icon: 'speaker-high', title: "The partner's voice", detail: p ? (voice !== 'device' && p.tts.length ? where(p.tts, '') : `Spoken by ${device}. Only the partner's words are used.`) : 'Checking…' },
    { icon: 'closed-captioning', title: 'Live captions', detail: captions ? `Made by the speech service of ${device}, which may send sound to its maker, such as Google or Apple. You can turn this off.` : 'Off.' },
  ];
  if (p?.pronunciation.length) rows.push({ icon: 'waveform', title: 'Pronunciation scores', detail: where(p.pronunciation, '') });
  return <List>{rows.map((r, i) => <Row key={r.title} {...r} last={i === rows.length - 1} />)}</List>;
}
