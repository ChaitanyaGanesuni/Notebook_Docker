import { File, Paths } from 'expo-file-system';
import { shareAsync } from 'expo-sharing';

/** Writes the text to a file and opens the share sheet, where it can be saved or sent. */
export async function saveFile(name: string, mime: string, text: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await shareAsync(file.uri, { mimeType: mime, dialogTitle: name });
}
