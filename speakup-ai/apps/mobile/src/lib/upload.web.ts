import type { AudioClip } from './localStore.types';

export async function appendClip(form: FormData, clip: AudioClip): Promise<void> {
  const blob = await (await fetch(clip.uri)).blob();
  form.append('audio', blob, 'speech');
}
export function discardClip(clip: AudioClip): void {
  if (clip.uri.startsWith('blob:')) URL.revokeObjectURL(clip.uri);
}
