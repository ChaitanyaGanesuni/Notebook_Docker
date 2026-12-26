import { styleText } from "node:util";
import type { Reporter } from "./compile.ts";
import type { BuildEvent } from "./events.ts";

const color = Boolean(process.stderr.isTTY) && !process.env.NO_COLOR;
type Style = Parameters<typeof styleText>[0];
export const paint = (style: Style, text: string) => (color ? styleText(style, text) : text);
export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

/** The inspector's method colours, three shades each, from the 256-colour palette every terminal has. */
const SHADES: Record<string, [number, number, number]> = { GET: [27, 26, 33], POST: [35, 29, 36], PUT: [214, 220, 208], PATCH: [44, 45, 38], DELETE: [160, 167, 124] };
const shade = (method: string, index = 0) => (SHADES[method] ?? [245, 243, 247])[index % 3]!;
export const tile = (method: string, text = "■") => (color ? `\x1b[38;5;${shade(method)}m${text}\x1b[39m` : text);

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const visible = (text: string) => text.replace(/\x1b\[[\d;]*m/g, "").length;

interface Cell {
  colour: number;
  jitter: number;
  chosen: boolean;
}

/** Every endpoint as a coloured cell, two rows to a line. They sweep in, and all but the chosen ones drop out. */
export class TerminalMosaic {
  private cells: Cell[] = [];
  private methods: string[] = [];
  private tools: { name: string; method: string; written: boolean }[] = [];
  private born = 0;
  private sorted = Infinity;
  scanning = false;

  read(endpoints: Extract<BuildEvent, { type: "read" }>["endpoints"], now: number): void {
    const tags = new Map<string, number>();
    this.cells = endpoints.map(([method, , tag, kept]) => {
      if (!tags.has(tag)) tags.set(tag, tags.size);
      return { colour: kept ? shade(method, tags.get(tag)) : 245, jitter: Math.random(), chosen: false };
    });
    this.methods = endpoints.map(([method]) => method);
    this.born = now;
  }

  choose(tools: { name: string; endpoint: number }[], now: number, written: boolean): void {
    this.tools = tools.map(({ name, endpoint }) => ({ name, method: this.methods[endpoint] ?? "", written }));
    // A cell can stand for several endpoints, so mark by position when drawing.
    for (const { endpoint } of tools) if (this.cells[endpoint]) this.cells[endpoint]!.chosen = true;
    this.scanning = false;
    this.sorted = now;
  }

  write(names: string[]): void {
    for (const tool of this.tools) if (names.includes(tool.name)) tool.written = true;
  }

  lines(columns: number, now: number): string[] {
    if (!this.cells.length) return [];
    // Once the rest have gone, the survivors close up into a single row that fills in as they're described.
    if (now - this.sorted > 1100) {
      const room = Math.floor((columns - 2) / 2);
      return [this.tools.slice(0, room).map(({ method, written }) => tile(method, written ? "■" : "□")).join(" ") + (this.tools.length > room ? "…" : "")];
    }
    const width = Math.min(columns - 1, 120);
    const total = Math.min(this.cells.length, width * 16);
    const wide = Math.min(6, Math.max(1, Math.floor((width * 8) / total)));
    const across = Math.floor(width / wide);
    const rows = Math.ceil(total / across);
    const group = this.cells.length / total;
    const sweep = this.scanning ? ((now / 1500) % 1.3) * across : -99;

    const at = (row: number, column: number): number | undefined => {
      const index = row * across + column;
      if (index >= total) return undefined;
      const members = this.cells.slice(Math.floor(index * group), Math.max(Math.floor(index * group) + 1, Math.floor((index + 1) * group)));
      const cell = members.find((member) => member.chosen) ?? members[0]!;
      if (now - this.born < (column / across) * 500 + (row / rows) * 150 + cell.jitter * 120) return undefined;
      if (Math.abs(column + row * 0.4 - sweep) < 1.6) return undefined;
      if (!cell.chosen && now - this.sorted > cell.jitter * 750) return undefined;
      return cell.colour;
    };
    const lines: string[] = [];
    for (let row = 0; row < rows; row += 2) {
      let line = "";
      for (let column = 0; column < across; column++) {
        const [top, bottom] = [at(row, column), at(row + 1, column)];
        const solid = wide > 2 ? wide - 1 : wide;
        const gap = " ".repeat(wide - solid);
        if (top !== undefined && bottom !== undefined) line += `\x1b[38;5;${top};48;5;${bottom}m${"▀".repeat(solid)}\x1b[0m${gap}`;
        else if (top !== undefined) line += `\x1b[38;5;${top}m${"▀".repeat(solid)}\x1b[0m${gap}`;
        else if (bottom !== undefined) line += `\x1b[38;5;${bottom}m${"▄".repeat(solid)}\x1b[0m${gap}`;
        else line += " ".repeat(wide);
      }
      lines.push(line);
    }
    return lines;
  }
}

/** Animated in place on a terminal, one plain line per step in logs. Everything goes to stderr. */
export function createReporter(): Reporter & { stop(): void } {
  const live = Boolean(process.stderr.isTTY);
  const mosaic = live && color && (process.stderr.columns ?? 0) >= 60 ? new TerminalMosaic() : undefined;
  const finished: string[] = [];
  let warnings: string[] = [];
  let label = "";
  let detail = "";
  let started = 0;
  let frame = 0;
  let height = 0;
  let ai = false;
  let timer: NodeJS.Timeout | undefined;

  const draw = () => {
    const columns = process.stderr.columns ?? 100;
    const spinner = label ? [`${paint("cyan", FRAMES[Math.floor(frame++ / 2) % FRAMES.length]!)} ${`${label.padEnd(20)} ${detail}`.slice(0, columns - 14)} ${paint("dim", seconds(performance.now() - started))}`] : [];
    const steps = [...finished, ...spinner];
    const picture = mosaic?.lines(columns, performance.now()) ?? [];
    const tall = (lines: string[]) => lines.reduce((sum, line) => sum + Math.max(1, Math.ceil(visible(line) / columns)), 0);
    // A region taller than the window can't be redrawn in place, so the picture gives way.
    const lines = picture.length && tall([...picture, "", ...steps]) < (process.stderr.rows ?? 24) - 1 ? [...picture, "", ...steps] : steps;
    // Synchronized output: terminals that know it swap whole frames, the rest ignore it.
    process.stderr.write(`\x1b[?2026h${height ? `\x1b[${height}A` : ""}\r\x1b[J${lines.map((line) => `${line}\n`).join("")}\x1b[?2026l`);
    height = tall(lines);
  };
  const run = () => {
    if (!live || timer) return;
    process.stderr.write("\x1b[?25l");
    process.once("exit", stop); // so an interrupted build gives the cursor back
    timer = setInterval(draw, 50);
  };
  const flush = () => {
    for (const message of warnings) {
      const line = `  ${paint("yellow", "!")} ${message}`;
      if (live) finished.push(line);
      else process.stderr.write(`${line}\n`);
    }
    warnings = [];
  };
  function stop(): void {
    flush();
    if (!timer) return;
    clearInterval(timer);
    timer = undefined;
    label = "";
    draw();
    process.off("exit", stop);
    process.stderr.write("\x1b[?25h");
  }

  return {
    start(next) {
      flush();
      [label, detail, started] = [next, "", performance.now()];
      if (mosaic) mosaic.scanning = ai && next === "Choose tools";
      run();
    },
    update(next) {
      detail = next;
    },
    done(result) {
      const line = `${paint("green", "✓")} ${label.padEnd(20)} ${result} ${paint("dim", seconds(performance.now() - started))}`;
      label = "";
      if (live) finished.push(line);
      else process.stderr.write(`${line}\n`);
      flush();
    },
    // Held until the step's own line is printed, so warnings sit under the step they belong to.
    warn: (message) => void warnings.push(message),
    emit(event) {
      if (event.type === "start") ai = event.ai;
      if (event.type === "read") mosaic?.read(event.endpoints, performance.now());
      if (event.type === "chosen") mosaic?.choose(event.tools, performance.now(), !ai);
      if (event.type === "described") mosaic?.write(event.tools.map((tool) => tool.name));
    },
    stop,
  };
}
