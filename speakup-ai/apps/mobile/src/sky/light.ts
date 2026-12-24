/** Colours of the sky from night (0) to full day (1). The value is the learner's share of today's speaking goal. */
type Rgb = readonly [number, number, number];
interface Sky {
  top: Rgb;
  mid: Rgb;
  low: Rgb;
  ground: Rgb;
  glow: Rgb;
}
const hex = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as Rgb;
const sky = (top: string, mid: string, low: string, ground: string, glow: string): Sky => ({ top: hex(top), mid: hex(mid), low: hex(low), ground: hex(ground), glow: hex(glow) });

const HOURS: readonly [number, Sky][] = [
  [0, sky('#04161F', '#07303B', '#125561', '#03131B', '#FF5B37')],
  [0.3, sky('#0A3140', '#17616B', '#6FA79B', '#06222D', '#FF6B3F')],
  [0.58, sky('#0E4F5E', '#216874', '#F0C593', '#0B3542', '#FF7A45')],
  [0.74, sky('#58B3C6', '#A3DAD8', '#FFE3B8', '#174F5E', '#FF8F4A')],
  [1, sky('#7CCBE0', '#CDEDEA', '#FFF3D6', '#1F6071', '#FFA04F')],
];

const blend = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function skyAt(light: number): Sky {
  const v = Math.max(0, Math.min(1, light));
  const next = Math.max(1, HOURS.findIndex(([at]) => at >= v));
  const [from, a] = HOURS[next - 1]!;
  const [to, b] = HOURS[next]!;
  const t = (v - from) / (to - from);
  return { top: blend(a.top, b.top, t), mid: blend(a.mid, b.mid, t), low: blend(a.low, b.low, t), ground: blend(a.ground, b.ground, t), glow: blend(a.glow, b.glow, t) };
}

export const css = (c: Rgb): string => `rgb(${c.map((v) => Math.round(v * 255)).join(', ')})`;
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** Between night and day there is a moment when neither white nor dark text reads well. The sky passes through it but never rests there. */
export const restingLight = (light: number): number => (light > 0.56 && light < 0.76 ? (light < 0.66 ? 0.56 : 0.76) : light);
const INK: Rgb = hex('#06232D');
export const inkOnSky = (light: number): 'white' | 'ink' => (contrastOnSky(light, 0.3, 'white') >= contrastOnSky(light, 0.3, 'ink') ? 'white' : 'ink');

const smooth = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/** Contrast of text against the sky at a height from 0 (top) to 1 (horizon). Follows the same blend as the shader. */
export function contrastOnSky(light: number, height: number, ink: 'white' | 'ink'): number {
  const s = skyAt(light);
  const back = luminance(blend(blend(s.top, s.mid, smooth(0, 0.62, height)), s.low, smooth(0.45, 1, height)));
  const text = ink === 'white' ? 1 : luminance(INK);
  return (Math.max(back, text) + 0.05) / (Math.min(back, text) + 0.05);
}
