import { useMemo } from "react";
import { cx } from "./controls";

/** How long a text takes to appear, in milliseconds. Long texts do not take longer to read. */
export const inkTime = (text: string) => Math.min(1100, 90 + words(text) * 26) + 550;
const words = (t: string) => (t.match(/\S+/g) ?? []).length;

/** Text that appears word by word. */
export function InkText({ text, className }: { text: string; className?: string }) {
  const parts = useMemo(() => text.split(/(\s+)/), [text]);
  const count = Math.ceil(parts.length / 2);
  const gap = Math.min(26, 1100 / Math.max(1, count));
  return (
    <p className={cx("ink whitespace-pre-wrap", className)} style={{ "--gap": `${gap}ms` } as React.CSSProperties}>
      {parts.map((p, i) =>
        i % 2 ? (
          p
        ) : (
          <span key={i} className="inline-block" style={{ "--i": i / 2 } as React.CSSProperties}>
            {p}
          </span>
        ),
      )}
    </p>
  );
}

export interface Piece {
  text: string;
  kind: "same" | "gone" | "new";
}

const plain = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "");

/** Compares two texts word by word. Returns the pieces of each side. */
export function compareWords(before: string, after: string): { before: Piece[]; after: Piece[] } {
  const a = before.match(/\S+\s*/g) ?? [];
  const b = after.match(/\S+\s*/g) ?? [];
  // Longer texts would take too much memory. They are shown without marks.
  if (a.length * b.length > 4_000_000) return { before: [{ text: before, kind: "same" }], after: [{ text: after, kind: "same" }] };
  const [x, y] = [a.map(plain), b.map(plain)];
  const w = b.length + 1;
  const t = new Uint16Array((a.length + 1) * w);
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i * w + j] = x[i] === y[j] ? t[(i + 1) * w + j + 1]! + 1 : Math.max(t[(i + 1) * w + j]!, t[i * w + j + 1]!);
  const out = { before: [] as Piece[], after: [] as Piece[] };
  const add = (side: Piece[], text: string, kind: Piece["kind"]) => {
    const last = side[side.length - 1];
    if (last?.kind === kind) last.text += text;
    else side.push({ text, kind });
  };
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && x[i] === y[j]) {
      add(out.before, a[i++]!, "same");
      add(out.after, b[j++]!, "same");
    } else if (j >= b.length || (i < a.length && t[(i + 1) * w + j]! >= t[i * w + j + 1]!)) add(out.before, a[i++]!, "gone");
    else add(out.after, b[j++]!, "new");
  }
  return out;
}
