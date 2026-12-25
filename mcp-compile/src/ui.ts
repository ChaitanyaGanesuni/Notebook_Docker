import { styleText } from "node:util";
import type { Reporter } from "./compile.ts";

const color = Boolean(process.stderr.isTTY) && !process.env.NO_COLOR;
type Style = Parameters<typeof styleText>[0];
export const paint = (style: Style, text: string) => (color ? styleText(style, text) : text);
export const seconds = (ms: number) => `${(ms / 1000).toFixed(1)}s`;

const FRAMES = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

/** One line per step, animated on a terminal and plain in logs. Everything goes to stderr. */
export function createReporter(): Reporter & { stop(): void } {
  const live = Boolean(process.stderr.isTTY);
  let label = "";
  let detail = "";
  let started = 0;
  let frame = 0;
  let timer: NodeJS.Timeout | undefined;
  let warnings: string[] = [];
  const clear = () => live && process.stderr.write("\r\x1b[2K");
  const draw = () => {
    const line = `${label.padEnd(20)} ${detail}`.slice(0, (process.stderr.columns ?? 100) - 12);
    process.stderr.write(`\r\x1b[2K${paint("cyan", FRAMES[frame++ % FRAMES.length]!)} ${line} ${paint("dim", seconds(performance.now() - started))}`);
  };
  const flush = () => {
    for (const message of warnings) process.stderr.write(`  ${paint("yellow", "!")} ${message}\n`);
    warnings = [];
  };
  const stop = () => {
    clearInterval(timer);
    timer = undefined;
    clear();
    flush();
  };
  return {
    start(next) {
      stop();
      [label, detail, started] = [next, "", performance.now()];
      if (live) timer = setInterval(draw, 80);
    },
    update(next) {
      detail = next;
    },
    done(result) {
      clearInterval(timer);
      timer = undefined;
      clear();
      process.stderr.write(`${paint("green", "✓")} ${label.padEnd(20)} ${result} ${paint("dim", seconds(performance.now() - started))}\n`);
      flush();
    },
    // Held until the step's own line is printed, so warnings sit under the step they belong to.
    warn: (message) => void warnings.push(message),
    stop,
  };
}
