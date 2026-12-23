import { File, Paths } from 'expo-file-system';
import { newId } from '@/lib/ids';

/** Makes downloaded sound playable and returns a way to remove it again. */
export async function saveSound(data: ArrayBuffer, mime: string): Promise<{ uri: string; release: () => void }> {
  const file = new File(Paths.cache, `voice-${newId()}.${/mpeg|mp3/.test(mime) ? 'mp3' : 'wav'}`);
  await file.write(new Uint8Array(data));
  return { uri: file.uri, release: () => file.exists && file.delete() };
}
