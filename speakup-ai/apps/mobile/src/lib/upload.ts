import { File } from 'expo-file-system';
import type { AudioClip } from './localStore.types';

export async function appendClip(form: FormData, clip: AudioClip): Promise<void> {
  // Expo's fetch reads the file itself; the React Native {uri} form is not supported there.
  form.append('audio', new File(clip.uri) as unknown as Blob, 'speech');
}
export function discardClip(clip: AudioClip): void {
  const file = new File(clip.uri);
  if (file.exists) file.delete();
}
