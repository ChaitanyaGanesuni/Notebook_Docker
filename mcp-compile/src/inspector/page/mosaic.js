import { calm } from "./dom.js";

const clamp = (value) => Math.min(1, Math.max(0, value));
const out = (value) => 1 - (1 - clamp(value)) ** 3;
const both = (value) => ((value = clamp(value)), value < 0.5 ? 4 * value ** 3 : 1 - (-2 * value + 2) ** 3 / 2);
const GRAVITY = 2900; // px/s²
const HEAD = 21;
const STRIP_HEAD = 18;

/** Squarified treemap: boxes with areas in proportion to `weights`, kept as near square as they'll go. */
function squarify(weights, width, height) {
  let [x, y, w, h, next] = [0, 0, width, height, 0];
  const scale = (width * height) / weights.reduce((sum, weight) => sum + weight, 0);
  const boxes = [];
  while (next < weights.length) {
    const side = Math.min(w, h);
    let [row, sum, worst] = [[], 0, Infinity];
    for (; next < weights.length; next++) {
      const area = weights[next] * scale;
      const total = sum + area;
      const ratio = Math.max(...[...row, area].map((item) => Math.max((side ** 2 * item) / total ** 2, total ** 2 / (side ** 2 * item))));
      if (ratio > worst) break;
      [row, sum, worst] = [[...row, area], total, ratio];
    }
    const depth = sum / side;
    let along = 0;
    for (const area of row) {
      const length = area / depth;
      boxes.push(w >= h ? { x, y: y + along, w: depth, h: length } : { x: x + along, y, w: length, h: depth });
      along += length;
    }
    if (w >= h) (x += depth), (w -= depth);
    else (y += depth), (h -= depth);
  }
  return boxes;
}

/** Cells that fill a box exactly, near square. The last row stretches rather than leaving a hole. */
function cells(n, width, height, wanted) {
  let best = { score: Infinity, rows: 1 };
  for (let rows = 1; rows <= n; rows++) {
    const score = Math.abs(Math.log((width * rows ** 2) / n / height / wanted));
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

/**
 * A map of the API: one tile per endpoint, coloured by method, in neighbourhoods by area.
 * It arrives as a solid slab, cracks into neighbourhoods, and the tiles turn over to show their colours.
 */
export class Mosaic {
  constructor(canvas, endpoints) {
    this.canvas = canvas;
    this.context = canvas.getContext("2d");
    const areas = new Map();
    this.tiles = endpoints.map(([method, path, area, kept], index) => {
      if (!areas.has(area)) areas.set(area, []);
      areas.get(area).push(index);
      return { method, path, area, kept, shade: (index * 7) % 3, jitter: Math.random(), spin: (Math.random() - 0.5) * 9, drift: (Math.random() - 0.5) * 130, chosen: false, picked: Infinity };
    });
    this.areas = [...areas].map(([name, members]) => ({ name, members })).sort((a, b) => b.members.length - a.members.length);
    this.born = this.sorted = this.settled = this.firstPick = Infinity;
    this.scanning = 0;
    this.focus = -1;
    this.readColours();
    Promise.all(['500 12px "Martian Mono"', "650 13px Archivo"].map((font) => document.fonts.load(font))).then(() => this.wake(), () => {});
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
        fills: [0, 9, 18].map((amount) => resolve(`m m-${name}`, `color-mix(in srgb, var(--c), ${lightText ? "#000" : "#fff"} ${amount}%)`)),
        text: resolve(`m m-${name}`, "var(--on)"),
      };
    }
    this.rule = resolve("", "var(--rule)");
    this.ink = resolve("", "var(--ink)");
    this.soft = resolve("", "var(--soft)");
    probe.remove();
  }

  layout(width, height, { margin, gutter, heads }) {
    const n = this.tiles.length;
    const inner = width - margin * 2 + gutter;
    const wide = 1.7; // names read better in wide boxes
    const blocks = squarify(this.areas.map(({ members }) => Math.max(members.length, n / 260)), inner, height * wide).map((box) => ({ x: margin + box.x, y: box.y / wide, w: box.w - gutter, h: box.h / wide - gutter, head: 0 }));
    const tiles = new Array(n);
    blocks.forEach((block, index) => {
      const { members } = this.areas[index];
      if (heads && this.areas.length > 1 && block.w > 46 && block.h > 50) block.head = HEAD;
      cells(members.length, block.w, block.h - block.head, n > 300 ? 1 : 1.5).forEach((cell, at) => {
        tiles[members[at]] = { x: block.x + cell.x, y: block.y + block.head + cell.y, w: cell.w, h: cell.h };
      });
    });
    return { tiles, blocks };
  }

  /** The band it settles into: only what was chosen, still grouped and named by area. */
  layoutStrip() {
    const { context, width, margin, stripHeight } = this;
    const areas = this.areas.map(({ name, members }) => ({ name, members: members.filter((index) => this.tiles[index].chosen) })).filter(({ members }) => members.length);
    context.font = "650 12.5px Archivo, sans-serif";
    const gap = Math.min(10, 300 / areas.length);
    const head = this.areas.length > 1 && areas.length < 40 ? STRIP_HEAD : 0;
    const names = areas.map(({ name }) => (head ? Math.min(130, context.measureText(name).width + 4) : 0));
    const room = width - margin * 2 - gap * (areas.length - 1);
    const taken = names.reduce((sum, name) => sum + name, 0);
    const total = areas.reduce((sum, { members }) => sum + members.length, 0);
    const tiles = [];
    let x = margin;
    const blocks = areas.map(({ name, members }, index) => {
      const w = taken < room ? names[index] + ((room - taken) * members.length) / total : (room * names[index]) / taken;
      members.forEach((member, at) => (tiles[member] = { x: x + (at * w) / members.length, y: head, w: w / members.length, h: stripHeight - head }));
      const block = { name, x, w, head };
      x += w + gap;
      return block;
    });
    this.strip = { tiles, blocks };
  }

  /** `full` is the opening map's height; `strip` the height of the band it settles into. */
  resize(width, full, strip) {
    [this.width, this.full, this.stripHeight] = [width, full, strip];
    const margin = (this.margin = width < 820 ? 16 : 28);
    this.slab = this.layout(width, full, { margin, gutter: 0, heads: false });
    this.map = this.layout(width, full, { margin, gutter: this.areas.length > 1 ? 10 : 0, heads: true });
    this.layoutStrip();
    const scale = Math.min(2, devicePixelRatio || 1);
    this.canvas.width = Math.round(width * scale);
    this.canvas.height = Math.round(full * scale);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${full}px`;
    this.scale = scale;
    this.wake();
  }

  appear(instant) {
    this.born = performance.now() - (instant ? 1e5 : 0);
    this.wake(2600);
  }

  scan(on) {
    this.scanning = on && !calm.matches ? performance.now() : 0;
    this.wake(500);
  }

  /** Claude has just named this one. */
  pick(index) {
    const tile = this.tiles[index];
    if (!tile || tile.picked !== Infinity) return;
    tile.picked = performance.now();
    this.firstPick = Math.min(this.firstPick, tile.picked);
    this.wake(900);
  }

  /** Let go of everything except the chosen endpoints. */
  sort(chosen, instant) {
    const keep = new Set(chosen);
    this.tiles.forEach((tile, index) => (tile.chosen = keep.has(index)));
    this.sorted = performance.now() - (instant ? 1e5 : 0);
    if (this.width) this.layoutStrip();
    this.wake(1700);
  }

  /** Regroup from the map into the strip. */
  settle(instant) {
    this.settled = performance.now() - (instant ? 1e5 : 0);
    this.wake(1300);
  }

  highlight(index) {
    if (this.focus === index) return;
    this.focus = index;
    this.wake();
  }

  box(index, now) {
    const mix = (from, to, amount) => (amount <= 0 ? from : amount >= 1 ? to : { x: from.x + (to.x - from.x) * amount, y: from.y + (to.y - from.y) * amount, w: from.w + (to.w - from.w) * amount, h: from.h + (to.h - from.h) * amount });
    const cracked = calm.matches ? 1 : both((now - this.born - 330) / 620);
    const settled = calm.matches ? Number(now >= this.settled) : both((now - this.settled - this.tiles[index].jitter * 220) / 820);
    const open = mix(this.slab.tiles[index], this.map.tiles[index], cracked);
    return this.strip.tiles[index] ? mix(open, this.strip.tiles[index], settled) : open;
  }

  rect(index) {
    return this.box(index, performance.now());
  }

  at(x, y) {
    const now = performance.now();
    return this.tiles.findIndex((tile, index) => {
      if (now > this.sorted && !tile.chosen) return false;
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
    const { context, width, full, scale } = this;
    const still = calm.matches;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.clearRect(0, 0, width, full);
    const age = now - this.born;
    // The slab comes down like a blind.
    const dropped = still ? 1 : both(age / 380);
    if (dropped <= 0) return void this.wake();
    context.save();
    context.beginPath();
    context.rect(0, 0, width, full * dropped);
    context.clip();

    const opened = still ? 1 : out((age - 520) / 420);
    const seconds = (now - this.scanning) / 1000;
    const swell = this.scanning ? out(seconds / 0.6) : 0;
    const faded = this.firstPick === Infinity ? 0 : out((now - this.firstPick) / 700) * 0.62;
    const late = []; // drawn on top

    const paint = (index) => {
      const tile = this.tiles[index];
      const { x, y, w, h } = this.box(index, now);
      const gap = Math.min(w * 0.2, w < 16 ? 1.5 : 3) * opened;
      const [cx, cy] = [x + w / 2, y + h / 2];
      const turn = still ? 1 : clamp((age - 640 - Math.hypot(cx, cy * 1.4) * 0.52 - tile.jitter * 130) / 400);
      const colour = this.colours[tile.method] ?? this.colours.other;
      const sinceSort = (now - this.sorted - tile.jitter * 380 - (1 - cy / full) * 240) / 1000;
      const falls = !tile.chosen && sinceSort > 0;
      let [dx, dy, angle, size, alpha] = [0, 0, 0, 1, 1];

      if (falls) {
        // Leave a mark where it was, then drop.
        const mark = Math.min(3, w / 3);
        context.globalAlpha = still ? 0 : 1 - out((now - this.settled) / 500);
        context.fillStyle = this.rule;
        context.fillRect(cx - mark / 2, cy - mark / 2, mark, mark);
        dy = still ? Infinity : 0.5 * GRAVITY * sinceSort ** 2 - 90 * sinceSort;
        if (cy + dy > full + w) return;
        dx = tile.drift * sinceSort;
        angle = tile.spin * sinceSort;
        alpha = 1 - faded;
      } else if (tile.picked !== Infinity || tile.chosen) {
        const t = (now - tile.picked) / 1000;
        if (t >= 0 && t < 1 && !still) size = 1 + Math.min(1.25, 26 / w) * Math.exp(-6.5 * t) * Math.cos(9 * t);
      } else if (tile.kept) {
        // Ripples spread from a point that wanders over the map while Claude reads it.
        if (swell) {
          const [px, py] = [width * (0.5 + 0.42 * Math.sin(seconds * 0.9)), full * (0.5 + 0.4 * Math.cos(seconds * 1.27))];
          size = 1 - swell * (0.2 + 0.2 * Math.sin(Math.hypot(cx - px, cy - py) / 46 - seconds * 6));
        }
        alpha = 1 - faded;
      }

      const [tw, th] = [Math.max(0.5, (w - gap) * size * Math.abs(Math.cos(Math.PI * turn))), Math.max(0.5, (h - gap) * size)];
      context.save();
      context.translate(cx + dx, cy + dy);
      if (angle) context.rotate(angle);
      context.globalAlpha = tile.kept ? alpha : 1;
      context.fillStyle = turn < 0.5 ? this.ink : tile.kept ? colour.fills[tile.shade] : this.rule;
      context.fillRect(-tw / 2, -th / 2, tw, th);
      if (tile.picked !== Infinity && this.settled > now) {
        const t = still ? 1 : (now - tile.picked) / 650;
        if (t < 1) {
          const reach = out(t) * 34;
          context.globalAlpha = 1 - t;
          context.strokeStyle = colour.fills[0];
          context.lineWidth = 2.5;
          context.strokeRect(-w / 2 - reach, -h / 2 - reach, w + reach * 2, h + reach * 2);
        }
      }
      context.restore();
      if (tile.kept && turn >= 1 && w > 74 && h > 40 && !falls && now < this.settled) this.label(tile, { x: cx - tw / 2, y: cy - th / 2, w: tw, h: th }, w, h, colour.text, swell && tile.picked === Infinity ? alpha * 0.85 : 1);
      if (index === this.focus) {
        context.globalAlpha = 1;
        context.strokeStyle = this.ink;
        context.lineWidth = 3;
        context.strokeRect(x + 1, y + 1, w - gap, h - gap);
      }
    };

    this.tiles.forEach((tile, index) => {
      if (tile.picked !== Infinity || tile.chosen || index === this.focus) late.push(index);
      else paint(index);
    });
    late.forEach(paint);
    this.names(now, age);
    context.restore();
    context.globalAlpha = 1;
    if (this.scanning || now < this.until) this.wake();
  }

  names(now, age) {
    const { context } = this;
    const write = (name, n, { x, y, w, head }, alpha, size) => {
      if (!head || alpha <= 0) return;
      context.save();
      context.beginPath();
      context.rect(x, y, w, head);
      context.clip();
      context.globalAlpha = alpha;
      context.font = `650 ${size}px Archivo, sans-serif`;
      context.fillStyle = this.ink;
      context.fillText(name, x, y + size);
      const after = context.measureText(name).width + 7;
      if (n && after + 24 < w) {
        context.fillStyle = this.soft;
        context.font = `500 ${size}px Archivo, sans-serif`;
        context.fillText(n, x + after, y + size);
      }
      context.restore();
    };
    if ("fontStretch" in context) context.fontStretch = "normal";
    const settled = calm.matches ? Number(now >= this.settled) : out((now - this.settled - 700) / 500);
    if (settled > 0) this.strip.blocks.forEach((block) => write(block.name, 0, { ...block, y: 0 }, settled, 12.5));
    const alpha = calm.matches ? Number(now < this.sorted) : out((age - 900) / 500) * (1 - out((now - this.sorted - 300) / 400));
    if (alpha > 0) this.map.blocks.forEach((block, index) => write(this.areas[index].name, this.areas[index].members.length, block, alpha, 13));
  }

  /** Lines are broken for the tile at rest, so they hold still while it pulses. */
  label({ path }, shown, w, h, colour, alpha) {
    const { context } = this;
    context.save();
    context.beginPath();
    context.rect(shown.x, shown.y, shown.w - 5, shown.h - 3);
    context.clip();
    context.globalAlpha = alpha;
    context.fillStyle = colour;
    if ("fontStretch" in context) context.fontStretch = "condensed";
    context.font = '500 11px "Martian Mono", monospace';
    const room = Math.max(1, Math.floor((h - 12) / 14));
    const lines = [];
    for (const part of path.split("/").filter(Boolean).map((part) => `/${part}`)) {
      const joined = (lines.at(-1) ?? "") + part;
      if (lines.length && context.measureText(joined).width < w - 16) lines[lines.length - 1] = joined;
      else lines.push(part);
    }
    const fits = Math.max(2, Math.floor((w - 14) / (context.measureText("0".repeat(20)).width / 20)));
    // The end of a path says more than its start.
    lines.slice(-room).forEach((line, index) => context.fillText(line.length > fits ? `${line.slice(0, fits - 1)}…` : line, shown.x + 8, shown.y + 18 + index * 14));
    context.restore();
  }
}
