import { parsePatch } from 'diff';
import type { PromptPatch } from '../../types.js';

export interface PromptLine {
  kind: 'same' | 'add' | 'del';
  text: string;
  /** Unchanged and outside the diff's context, so it is folded away in the "Changes" view. */
  far: boolean;
}

/** Rebuilds the full prompt with its changes in place, from the patched text and the diff. */
export function promptLines({ diff, patched }: PromptPatch): PromptLine[] {
  const after = patched.replace(/\r?\n$/, '').split(/\r?\n/);
  const lines: PromptLine[] = [];
  let next = 0;
  for (const hunk of parsePatch(diff)[0]?.hunks ?? []) {
    // A hunk that adds nothing names the line before it, so its first line is one later.
    const start = hunk.newLines === 0 ? hunk.newStart : hunk.newStart - 1;
    while (next < start && next < after.length) lines.push({ kind: 'same', text: after[next++]!, far: true });
    for (const line of hunk.lines) {
      const text = line.slice(1).replace(/\r$/, '');
      if (line.startsWith('-')) lines.push({ kind: 'del', text, far: false });
      else if (line.startsWith('+') || line.startsWith(' ')) {
        lines.push({ kind: line.startsWith('+') ? 'add' : 'same', text, far: false });
        next += 1;
      }
    }
  }
  while (next < after.length) lines.push({ kind: 'same', text: after[next++]!, far: true });
  return lines;
}
