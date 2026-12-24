import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { Button, IconButton, useAsk, type IconName } from '@/ui';
import { saveSound } from '@/voice/clipFile';
import { play, type Playing } from '@/voice/playback';
import { say } from '@/voice/speaker';

let sounding: Playing | null = null;
/** Only one sound at a time, whichever button started it. */
export function playSound(uri: string): Playing {
  sounding?.stop();
  const mine = play({ uri });
  sounding = mine;
  void mine.done.then(() => {
    if (sounding === mine) sounding = null;
  });
  return mine;
}

/** Plays a recording kept on the server. Browsers cannot send a header with an audio address, so it is fetched first. */
export function RecordingButton({ messageId }: { messageId: string }) {
  const [state, setState] = useState<'idle' | 'playing'>('idle');
  const playing = useRef<Playing | null>(null);
  const live = useRef(true);
  const ask = useAsk();
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      playing.current?.stop();
    };
  }, []);
  const toggle = async () => {
    if (state === 'playing') return playing.current?.stop();
    setState('playing');
    try {
      const { data, mime } = await api.bytes('GET', `/messages/${messageId}/audio`);
      const clip = await saveSound(data, mime);
      if (live.current) {
        playing.current = playSound(clip.uri);
        await playing.current.done;
      }
      clip.release();
    } catch {
      if (live.current) void ask({ title: 'This recording could not be played', body: 'It may have been deleted already.', actions: [{ label: 'OK', value: 'ok' }] });
    }
    if (live.current) setState('idle');
  };
  return <IconButton icon={state === 'playing' ? 'stop' : 'play'} size={18} filled label={state === 'playing' ? 'Stop' : 'Play my recording'} onPress={() => void toggle()} />;
}

/** Reads a phrase aloud with the partner's voice. */
export function SayButton({ text, slow, label, icon = 'speaker-high' }: { text: string; slow?: boolean; label?: string; icon?: IconName }) {
  const [busy, setBusy] = useState(false);
  const ask = useAsk();
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => void (live.current = false);
  }, []);
  const go = async () => {
    setBusy(true);
    const heard = await say(text, slow);
    if (!live.current) return;
    setBusy(false);
    // A phrase stopped by the next one also counts as not finished, so this only speaks up when there is no voice at all.
    if (!heard) void ask({ title: 'No voice available', body: 'This device has no English voice. Install one in the text-to-speech settings of your phone, or set up a server voice.', actions: [{ label: 'OK', value: 'ok' }] });
  };
  return label ? <Button kind="secondary" icon={icon} label={label} onPress={() => void go()} disabled={busy} style={{ flex: 1 }} /> : <IconButton icon={icon} size={18} filled label={`Hear: ${text}`} onPress={() => void go()} disabled={busy} />;
}
