/** Which demo to show: a licensed clip for the chosen presenter if there is one, else the illustrated figure. */
export type ClipSet = { female?: number; male?: number; pair?: number };

export type DemoChoice =
  | { kind: 'clip'; source: number; presenter: 'female' | 'male' | 'pair'; substituted: boolean }
  | { kind: 'figure' };

export function pickDemo(clips: ClipSet | undefined, pair: boolean, presenter: 'female' | 'male'): DemoChoice {
  if (!clips) return { kind: 'figure' };
  if (pair) return clips.pair !== undefined ? { kind: 'clip', source: clips.pair, presenter: 'pair', substituted: false } : { kind: 'figure' };
  const own = clips[presenter];
  if (own !== undefined) return { kind: 'clip', source: own, presenter, substituted: false };
  // The other presenter's clip still beats a drawing; the label says so.
  const other = presenter === 'male' ? 'female' : 'male';
  const alt = clips[other];
  return alt !== undefined ? { kind: 'clip', source: alt, presenter: other, substituted: true } : { kind: 'figure' };
}
