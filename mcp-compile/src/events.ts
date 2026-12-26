import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Reporter } from "./compile.ts";

/** `[method, path, tag, 1 if it passed the filters]`; a big API has over a thousand, so keep them small. */
export type EndpointRow = [method: string, path: string, tag: string, kept: 0 | 1];

/** What happens during a build, in the order it happens. The browser's build view is drawn from nothing else. */
export type BuildEvent =
  | { type: "start"; source: string; steps: string[]; ai: boolean }
  | { type: "step"; label: string }
  | { type: "detail"; text: string }
  | { type: "step-done"; detail: string }
  | { type: "warn"; message: string }
  | { type: "read"; title: string; kind: string; baseUrl: string; endpoints: EndpointRow[] }
  /** Claude is still choosing, and has just named this one. `chosen` has the final word. */
  | { type: "picked"; endpoint: number }
  /** `endpoint` indexes into the rows from `read`; `spec` is the description before Claude rewrote it. */
  | { type: "chosen"; slug: string; tools: { name: string; title: string; endpoint: number; spec: string }[] }
  /** The next few words of a description as Claude writes it. `fresh` starts that tool's text over. */
  | { type: "writing"; tool: string; text: string; fresh?: true }
  | { type: "described"; tools: { name: string; title: string; description: string }[] }
  | { type: "requests"; requests: { tool: string; request: string }[] }
  /** One routing decision: `tool` is the right answer, `chose` is what Claude picked. */
  | { type: "decided"; request: string; tool: string; chose: string }
  | { type: "routed"; misses: { request: string; expected: string; chose: string }[] }
  | { type: "testing"; perTool: Record<string, number> }
  | { type: "tested"; name: string; ok: boolean }
  | { type: "done"; tests: number; costUsd: number }
  | { type: "failed"; message: string };

export type Stamped = BuildEvent & { /** Milliseconds since the build started. */ t: number };

/** Pass everything through to `inner`, and also turn it into one stream of events. */
export function recorder(inner: Reporter, onEvent: (event: Stamped) => void): Reporter & { events: Stamped[] } {
  const events: Stamped[] = [];
  const started = performance.now();
  const add = (event: BuildEvent) => {
    const stamped = { ...event, t: Math.round(performance.now() - started) };
    events.push(stamped);
    onEvent(stamped);
  };
  return {
    events,
    start(label) {
      inner.start(label);
      add({ type: "step", label });
    },
    update(text) {
      inner.update(text);
      add({ type: "detail", text });
    },
    done(detail) {
      inner.done(detail);
      add({ type: "step-done", detail });
    },
    warn(message) {
      inner.warn(message);
      add({ type: "warn", message });
    },
    emit(event) {
      inner.emit(event);
      add(event);
    },
  };
}

const FILE = path.join(".mcp-compile", "build.json");

/** Kept beside the server so `inspect` can replay the build and show the spec's original wording. */
export async function saveBuild(dir: string, events: Stamped[]): Promise<void> {
  await mkdir(path.dirname(path.join(dir, FILE)), { recursive: true });
  await writeFile(path.join(dir, FILE), JSON.stringify(events));
}

export async function loadBuild(dir: string): Promise<Stamped[]> {
  try {
    const events = JSON.parse(await readFile(path.join(dir, FILE), "utf8"));
    return Array.isArray(events) ? events : [];
  } catch {
    return []; // compiled by an older version, or the record was deleted
  }
}
