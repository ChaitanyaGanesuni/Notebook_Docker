export async function saveSound(data: ArrayBuffer, mime: string): Promise<{ uri: string; release: () => void }> {
  const uri = URL.createObjectURL(new Blob([data], { type: mime }));
  return { uri, release: () => URL.revokeObjectURL(uri) };
}
