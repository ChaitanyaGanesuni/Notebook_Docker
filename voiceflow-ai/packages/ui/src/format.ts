export const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;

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

/** The text on one line, without Markdown marks. Lines without a full stop get a comma, so lists stay readable. */
export function preview(text: string): string {
  const { subject, body } = splitSubject(text);
  const lines = body.split("\n").flatMap((l) => l.replace(/^\s*(#+|[-*])\s*(\[.\]\s*)?/, "").trim() || []);
  const line = lines.map((l, i) => (i === lines.length - 1 || /[.,:;!?।]$/.test(l) ? l : `${l},`)).join(" ");
  return subject ? `${subject}. ${line}` : line;
}

export const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
/** Groups rows under "Today", "Yesterday" and dates, in the order they come. */
export function byDay<T extends { created_at: string }>(rows: T[]): [string, T[]][] {
  const days = new Map<string, T[]>();
  for (const r of rows) {
    const day = when(r.created_at).split(",")[0]!;
    days.set(day, [...(days.get(day) ?? []), r]);
  }
  return [...days];
}
