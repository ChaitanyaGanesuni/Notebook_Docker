import type { Catalog } from "./api";

export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

export const megabytes = (b: number) => `${Math.round(b / 1_000_000)} MB`;

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export function when(iso: string): string {
  const d = new Date(iso);
  const time = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const days = Math.ceil((start.getTime() - d.getTime()) / 86_400_000);
  if (days <= 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === start.getFullYear() ? undefined : "numeric" }) + `, ${time}`;
}

export const modeLabel = (c: Catalog, id: string) => c.modes.find((m) => m.id === id)?.label ?? id;
export const languageLabel = (c: Catalog, id: string | null) => (id ? (c.languages.find((l) => l.id === id)?.label ?? id) : "Not detected");

/** A title from the first line of text, without Markdown marks. */
export function titleFrom(text: string): string {
  const line = text.split("\n").map((l) => l.replace(/^((#+|[-*]|\d+\.|\[.\]|Subject:)\s*)+/i, "").trim()).find(Boolean) ?? "";
  if (line.length <= 60) return line || "Untitled";
  return line.slice(0, 60).replace(/\s+\S*$/, "") + "…";
}

/** Splits an email saved as "Subject: …" into its two parts. */
export function splitSubject(text: string): { subject: string | null; body: string } {
  const m = /^Subject: (.*)\n\n([\s\S]*)$/.exec(text);
  return m ? { subject: m[1]!, body: m[2]! } : { subject: null, body: text };
}

export const joinSubject = (subject: string | null, body: string) => (subject === null ? body : `Subject: ${subject}\n\n${body}`);

export const plainShortcut = (s: string) => s.replace(/Control/gi, "Ctrl").split("+").join(" + ");
