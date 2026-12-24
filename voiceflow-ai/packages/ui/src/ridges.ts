/* The landscape. Each hill is a line of heights: a slow shape of its own, plus the voice.
   Sound rises under the sun and travels outward, faster on the near hills than on the far ones. */

export type RidgeMode = "idle" | "live" | "paused" | "working" | "flat";

interface Layer {
  /** Distance below the horizon, relief and reach of the voice, as parts of the height. */
  at: number;
  relief: number;
  voice: number;
  /** Pixels between two peaks, and how pointed they are. */
  width: number;
  peaks: number;
  /** Pixels a second: how fast sound travels, and how fast the hill drifts at rest. */
  speed: number;
  drift: number;
  /** How quickly the hill follows the voice, from 0 to 1. */
  follow: number;
  trees: number;
}

const LAYERS: Layer[] = [
  { at: 0.0, relief: 0.2, voice: 0.4, width: 300, peaks: 0.9, speed: 150, drift: 1.2, follow: 0.2, trees: 0 },
  { at: 0.06, relief: 0.13, voice: 0.33, width: 230, peaks: 0.65, speed: 210, drift: 2, follow: 0.3, trees: 0 },
  { at: 0.13, relief: 0.1, voice: 0.24, width: 270, peaks: 0.35, speed: 280, drift: 3, follow: 0.42, trees: 0 },
  { at: 0.22, relief: 0.085, voice: 0.1, width: 330, peaks: 0.12, speed: 360, drift: 4.5, follow: 0.36, trees: 0.62 },
  { at: 0.36, relief: 0.07, voice: 0.045, width: 460, peaks: 0, speed: 460, drift: 6.5, follow: 0.5, trees: 1 },
];
export const FAR = [0, 1, 2];
export const NEAR = [3, 4];

const STEP = 1 / 60;
const PAST = 600;

const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth noise from 0 to 1. */
const noise = (x: number, seed: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i + seed * 57) * (1 - u) + hash(i + 1 + seed * 57) * u;
};

type Rgb = [number, number, number];
function rgb(s: string): Rgb {
  const v = s.trim();
  if (v[0] === "#") return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)) as Rgb;
  return (v.match(/[\d.]+/g) ?? [0, 0, 0]).slice(0, 3).map(Number) as Rgb;
}
const css = (c: Rgb, a = 1) => `rgb(${c.map(Math.round).join(" ")} / ${a})`;
const mix = (a: Rgb, b: Rgb, t: number) => a.map((v, i) => v + (b[i]! - v) * t) as Rgb;

/** Where to look: the height of the horizon and of the voice's origin, as parts of the canvas. */
export interface View {
  horizon: number;
  origin: number;
  /** The size that hills and trees are drawn for. */
  scale: number;
  /** The nearest hill starts at least this far above the bottom, in pixels, so that text can stand on it. */
  ground: number;
}

export class RidgeField {
  mode: RidgeMode = "idle";
  /** The level shown now, from 0 to 1. */
  level = 0;
  private target = 0;
  private time = Math.random() * 400;
  private rest = 1;
  private live = 0;
  private work = 0;
  private spare = 0;
  private now = LAYERS.map(() => 0);
  private past = LAYERS.map(() => new Float32Array(PAST));
  private head = 0;

  hear(level: number) {
    this.target = Math.min(1, Math.max(0, level));
  }

  /** Whether anything still moves apart from the slow drift. */
  get settled() {
    return this.mode !== "live" && this.mode !== "working" && this.live < 0.004 && Math.abs(this.rest - (this.mode === "flat" ? 0.36 : this.mode === "paused" ? 0.42 : 1)) < 0.004;
  }

  step(dt: number) {
    this.spare = Math.min(0.25, this.spare + dt);
    while (this.spare >= STEP) {
      this.spare -= STEP;
      const { mode } = this;
      const goal = mode === "live" ? this.target : 0;
      this.level += (goal - this.level) * (goal > this.level ? 0.4 : 0.13);
      const ease = (v: number, to: number, k: number) => v + (to - v) * k;
      this.rest = ease(this.rest, mode === "idle" ? 1 : mode === "flat" ? 0.36 : mode === "working" ? 0.16 : 0.42, 0.035);
      this.live = ease(this.live, mode === "live" || mode === "paused" ? 1 : 0, 0.05);
      this.work = ease(this.work, mode === "working" ? 1 : 0, 0.04);
      this.time += STEP;
      if (mode === "paused") continue;
      this.head = (this.head + 1) % PAST;
      LAYERS.forEach((l, i) => {
        this.now[i] = this.now[i]! + (this.level - this.now[i]!) * l.follow;
        this.past[i]![this.head] = this.now[i]!;
      });
    }
  }

  private height(k: number, x: number, w: number, view: View): number {
    const l = LAYERS[k]!;
    const s = view.scale;
    const wx = x / s + this.time * l.drift + k * 911;
    const a = noise(wx / l.width, k);
    const b = noise((wx / l.width) * 2.3, k + 9);
    const round = a * 0.72 + b * 0.28;
    const sharp = 1 - Math.abs(2 * noise((wx / l.width) * 1.15, k + 4) - 1);
    let y = (round * (1 - l.peaks) + sharp * sharp * l.peaks) * l.relief * this.rest;
    if (this.live > 0.002) {
      const d = Math.abs(x - view.origin * w) / s;
      const age = (d / l.speed) * 60;
      const at = Math.floor(age);
      if (at < PAST - 2) {
        const p = this.past[k]!;
        const one = p[(this.head - at + PAST) % PAST]!;
        const two = p[(this.head - at - 1 + PAST) % PAST]!;
        const heard = one + (two - one) * (age - at);
        const rough = 0.62 + 0.38 * noise(wx / 46, k + 20);
        y += heard * rough * l.voice * this.live * Math.exp(-d / 900);
      }
    }
    if (this.work > 0.002) y += this.work * l.relief * 0.3 * (1 + Math.sin(x / s / 70 - this.time * (2.2 + k * 0.5) + k));
    return y;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, layers: number[], style: CSSStyleDeclaration, view: View) {
    const color = (name: string) => rgb(style.getPropertyValue(name));
    const sky = color("--sky-2");
    const size = Math.min(720 * view.scale, h * 1.15);
    const STARS = Number(style.getPropertyValue("--stars"));
    if (STARS && layers[0] === 0) {
      for (let i = 0; i < 70; i++) {
        const glow = 0.25 + 0.6 * hash(i + 3) * (0.6 + 0.4 * Math.sin(this.time * (0.4 + hash(i)) + i));
        ctx.fillStyle = `rgb(239 230 205 / ${glow})`;
        const r = 0.5 + hash(i + 7) * 0.8;
        ctx.beginPath();
        ctx.arc(hash(i + 1) * w, hash(i + 2) * h * view.horizon * 0.9, r, 0, 7);
        ctx.fill();
      }
    }
    for (const k of layers) {
      const l = LAYERS[k]!;
      const base = k === 4 ? Math.min(view.horizon * h + l.at * size, h - view.ground) : view.horizon * h + l.at * size;
      const n = Math.ceil(w / 5);
      const ys = new Float32Array(n + 1);
      let top = h;
      for (let i = 0; i <= n; i++) {
        ys[i] = base - this.height(k, i * 5, w, view) * size;
        top = Math.min(top, ys[i]!);
      }
      if (top > h) continue;
      const line = (dy: number) => {
        ctx.beginPath();
        ctx.moveTo(0, ys[0]! + dy);
        for (let i = 1; i <= n; i++) ctx.lineTo(i * 5, ys[i]! + dy);
      };
      const own = color(`--hill-${k + 1}`);
      // The colour is strongest at the ridge and sinks into mist, as in a woodblock print.
      const fill = ctx.createLinearGradient(0, top, 0, base + size * 0.12);
      fill.addColorStop(0, css(own));
      fill.addColorStop(1, css(mix(own, sky, k === 4 ? 0 : 0.5 - k * 0.09)));
      if (l.trees) this.plant(ctx, k, w, h, size, base, view, css(own));
      line(0);
      ctx.lineTo(w, h + 2);
      ctx.lineTo(0, h + 2);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      // Light on the ridge, then the carver's lines below it.
      ctx.lineWidth = 1.2;
      const light = mix(own, [255, 246, 220], STARS ? 0.22 : 0.5);
      for (let i = 0; i < 4; i++) {
        ctx.strokeStyle = css(light, (0.5 - i * 0.12) * (k === 4 ? 0.5 : 1));
        line((i * (7 + k * 2) + 0.6) * view.scale);
        ctx.stroke();
      }
    }
  }

  private plant(ctx: CanvasRenderingContext2D, k: number, w: number, h: number, size: number, base: number, view: View, fill: string) {
    const l = LAYERS[k]!;
    const s = view.scale;
    const gap = 26 * l.trees + 6;
    const shift = this.time * l.drift + k * 911;
    ctx.fillStyle = fill;
    const first = Math.floor(shift / gap);
    for (let i = first; i <= first + w / s / gap + 1; i++) {
      // Trees stand in groups, with clearings between them.
      if (noise(i / 7, k + 31) < 0.46 || hash(i + k) < 0.18) continue;
      const x = (i * gap + hash(i * 3 + k) * gap - shift) * s;
      const tall = (15 + hash(i * 7 + k) * 19) * (0.45 + l.trees * 0.85) * s;
      const y = base - this.height(k, x, w, view) * size + 3 * s;
      if (y - tall > h) continue;
      ctx.beginPath();
      for (let j = 0; j < 3; j++) {
        const t = y - tall * (1 - j * 0.2);
        const half = tall * (0.11 + j * 0.065);
        ctx.moveTo(x, t);
        ctx.lineTo(x + half, t + tall * 0.42);
        ctx.lineTo(x - half, t + tall * 0.42);
      }
      ctx.rect(x - tall * 0.025, y - tall * 0.25, tall * 0.05, tall * 0.28);
      ctx.fill();
    }
  }
}
