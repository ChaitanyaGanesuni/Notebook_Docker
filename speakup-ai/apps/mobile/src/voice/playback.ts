import { createAudioPlayer, type AudioSource } from 'expo-audio';

export interface Playing {
  /** True when it was heard to the end. */
  done: Promise<boolean>;
  stop(): void;
}

/** Plays one sound. Always settles, even when the device never reports that it finished. The length is unknown on some devices. */
export function play(source: AudioSource, onStart?: (lengthMs: number | null) => void): Playing {
  const player = createAudioPlayer(source, { updateInterval: 100 });
  let settle: (heard: boolean) => void = () => undefined;
  let over = false;
  let started = false;
  const done = new Promise<boolean>((resolve) => {
    settle = (heard) => {
      if (over) return;
      over = true;
      clearTimeout(watchdog);
      sub.remove();
      player.remove();
      resolve(heard);
    };
  });
  let watchdog = setTimeout(() => settle(false), 6000);
  const sub = player.addListener('playbackStatusUpdate', (s) => {
    if (s.didJustFinish) return settle(true);
    if ((s as { error?: string }).error) return settle(false);
    if (s.playing && !started) {
      started = true;
      onStart?.(s.duration > 0 ? (s.duration - s.currentTime) * 1000 : null);
    }
    if (started && s.duration > 0 && !over) {
      clearTimeout(watchdog);
      watchdog = setTimeout(() => settle(true), (s.duration - s.currentTime) * 1000 + 3000);
    }
  });
  player.play();
  return { done, stop: () => settle(false) };
}
