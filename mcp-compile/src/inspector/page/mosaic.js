import { calm } from "./dom.js";

const clamp = (value) => Math.min(1, Math.max(0, value));
const out = (value) => 1 - (1 - clamp(value)) ** 3;
const both = (value) => ((value = clamp(value)), value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2);

/** Every endpoint of the API as one tile, coloured by method and shaded by tag. */
export class Mosaic {
  constructor(canvas, endpoints) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    const tags = new Map();
    this.tiles = endpoints.map(([method, path, tag, kept]) => {
      if (!tags.has(tag)) tags.set(tag, tags.size);
      return { method, path, tag, kept, shade: tags.get(tag) % 3, jitter: Math.random(), chosen: false };
    });
    this.born = Infinity;
    this.sorted = Infinity;
    this.settled = Infinity;
    this.scanning = 0;
    this.focus = -1;
    this.readColours();
    document.fonts.load('500 12px "Martian Mono"').then(() => this.wake(), () => {});
    this.scheme = matchMedia("(prefers-color-scheme: dark)");
    this.scheme.addEventListener("change", () => (this.readColours(), this.wake()));
  }

  readColours() {
    const probe = document.createElement("span");
    document.body.append(probe);
    const resolve = (className, value) => {
      probe.className = className;
      probe.style.color = value;
      return getComputedStyle(probe).color;
    };
    this.colours = {};
    for (const name of ["GET", "POST", "PUT", "PATCH", "DELETE", "other"]) {
      const lightText = !["PUT", "PATCH"].includes(name);
      this.colours[name] = {
        // Shades move away from the text colour, so labels stay readable on all three.
        fills: [0, 13, 26].map((amount) => resolve(`m m-${name}`, `color-mix(in srgb, var(--c), ${lightText ? "#000" : "#fff"} ${amount}%)`)),
        text: resolve(`m m-${name}`, "var(--on)"),
      };
    }
    this.rule = resolve("", "var(--rule)");
    this.ink = resolve("", "var(--ink)");
    probe.remove();
  }

  /** Fill a box exactly with every tile, as near square as they'll go. */
  arrange(width, height) {
    const n = this.tiles.length;
    let best = { score: Infinity, rows: 1 };
    for (let rows = 1; rows <= Math.min(n, 80); rows++) {
      const ratio = (width * rows) / n / (height / rows);
      const score = Math.abs(Math.log(ratio / (n > 300 ? 1 : 1.5)));
      if (score < best.score) best = { score, rows };
    }
    const { rows } = best;
    const boxes = [];
    for (let row = 0; row < rows; row++) {
      const inRow = Math.floor(n / rows) + (row < n % rows ? 1 : 0);
      for (let column = 0; column < inRow; column++) boxes.push({ x: (column * width) / inRow, y: (row * height) / rows, w: width / inRow, h: height / rows });
    }
    return boxes;
  }

  /** `full` is the opening picture; `strip` is the band it settles into once the tools are out. */
  resize(width, full, strip) {
    this.width = width;
    this.full = full;
    this.layouts = [this.arrange(width, full), this.arrange(width, strip)];
    const scale = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(full * scale);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${full}px`;
    this.scale = scale;
    this.wake();
  }

  /** Regroup from the opening picture into the strip. */
  settle(instant) {
    this.settled = performance.now() - (instant ? 1e5 : 0);
    this.wake(1300);
  }

  box(index, now) {
    const [from, to] = [this.layouts[0][index], this.layouts[1][index]];
    const progress = calm.matches ? Number(now >= this.settled) : both((now - this.settled - this.tiles[index].jitter * 200) / 800);
    if (progress <= 0) return from;
    if (progress >= 1) return to;
    const mix = (key) => from[key] + (to[key] - from[key]) * progress;
    return { x: mix("x"), y: mix("y"), w: mix("w"), h: mix("h") };
  }

  appear(instant) {
    this.born = performance.now() - (instant ? 1e5 : 0);
    this.wake(1600);
  }

  scan(on) {
    this.scanning = on && !calm.matches ? performance.now() : 0;
    this.wake(400);
  }

  /** Let go of everything except the chosen endpoints. */
  sort(chosen, instant) {
    const keep = new Set(chosen);
    this.tiles.forEach((tile, index) => (tile.chosen = keep.has(index)));
    this.sorted = performance.now() - (instant ? 1e5 : 0);
    this.wake(1500);
  }

  highlight(index) {
    if (this.focus === index) return;
    this.focus = index;
    this.wake();
  }

  rect(index) {
    return this.box(index, performance.now());
  }

  at(x, y) {
    const now = performance.now();
    return this.tiles.findIndex((_, index) => {
      const box = this.box(index, now);
      return x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.h;
    });
  }

  /** Draw now, and keep drawing for `ms`. Idle otherwise. */
  wake(ms = 0) {
    this.until = Math.max(this.until ?? 0, performance.now() + ms);
    this.frame ??= requestAnimationFrame((now) => this.draw(now));
  }

  draw(now) {
    this.frame = undefined;
    if (!this.width) return;
    const { context, width } = this;
    context.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    context.clearRect(0, 0, width, this.full);
    const sweep = this.scanning ? (((now - this.scanning) / 1700) % 1.45) * width - width * 0.08 : undefined;

    this.tiles.forEach((tile, index) => {
      const { x, y, w, h } = this.box(index, now);
      const gap = w < 16 ? 1.5 : 3;
      const grown = calm.matches ? 1 : out((now - this.born - (x / width) * 520 - (y / this.full) * 240 - tile.jitter * 90) / 420);
      if (grown <= 0) return;
      const gone = tile.chosen ? 0 : calm.matches ? Number(now >= this.sorted) : both((now - this.sorted - tile.jitter * 620) / 460);
      let size = grown * (1 - gone * 0.7);
      if (sweep !== undefined && tile.kept) {
        const near = Math.exp(-(((x + w / 2 + y * 0.45 - sweep) / 90) ** 2));
        size *= 1 - near * 0.42;
      }
      const tw = Math.max(1, (w - gap) * size);
      const th = Math.max(1, (h - gap) * size);
      const colour = this.colours[tile.method] ?? this.colours.other;
      const fill = (style, alpha) => {
        context.globalAlpha = alpha;
        context.fillStyle = style;
        context.fillRect(x + (w - tw) / 2, y + (h - th) / 2, tw, th);
      };
      if (!tile.kept || gone > 0) fill(this.rule, 1);
      if (tile.kept && gone < 1) fill(colour.fills[tile.shade], 1 - gone);
      if (tile.kept && w > 88 && h > 46 && size > 0.9) this.label(tile, x, y, w, h, colour.text, 1 - gone);
      if (index === this.focus) {
        context.globalAlpha = 1;
        context.strokeStyle = this.ink;
        context.lineWidth = 3;
        context.strokeRect(x + 1, y + 1, w - gap, h - gap);
      }
    });
    context.globalAlpha = 1;
    if (this.scanning || now < this.until) this.wake();
  }

  label({ method, path }, x, y, w, h, colour, alpha) {
    const { context } = this;
    context.save();
    context.beginPath();
    context.rect(x, y, w - 8, h - 6);
    context.clip();
    context.globalAlpha = alpha;
    context.fillStyle = colour;
    if ("fontStretch" in context) context.fontStretch = "condensed";
    context.font = '500 11px "Martian Mono", monospace';
    const room = Math.floor((h - 12) / 14);
    const lines = [];
    for (const part of path.split("/").filter(Boolean).map((part) => `/${part}`)) {
      const joined = (lines.at(-1) ?? "") + part;
      if (lines.length && context.measureText(joined).width < w - 16) lines[lines.length - 1] = joined;
      else lines.push(part);
    }
    // The end of a path says more than its start.
    lines.slice(-room).forEach((line, index) => context.fillText(line, x + 8, y + 18 + index * 14));
    context.restore();
  }
}
