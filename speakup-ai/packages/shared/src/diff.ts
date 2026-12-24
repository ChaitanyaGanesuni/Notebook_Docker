export interface DiffWord {
  text: string;
  /** SAME stays, REMOVED was only said, ADDED is only in the better sentence. */
  kind: 'SAME' | 'REMOVED' | 'ADDED';
}
const bare = (w: string) => w.toLowerCase().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').replace(/’/g, "'");

/** Which words changed between what was said and the better version. Punctuation and capitals do not count as changes. */
export function diffWords(said: string, better: string): DiffWord[] {
  const a = said.split(/\s+/).filter(Boolean);
  const b = better.split(/\s+/).filter(Boolean);
  const common = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--) common[i]![j] = bare(a[i]!) === bare(b[j]!) ? common[i + 1]![j + 1]! + 1 : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
  const out: DiffWord[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && bare(a[i]!) === bare(b[j]!)) {
      out.push({ text: b[j]!, kind: 'SAME' });
      i++;
      j++;
    } else if (i < a.length && (j >= b.length || common[i + 1]![j]! >= common[i]![j + 1]!)) out.push({ text: a[i++]!, kind: 'REMOVED' });
    else out.push({ text: b[j++]!, kind: 'ADDED' });
  }
  return out;
}
