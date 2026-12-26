import { snake } from "./text.ts";
import type { Operation } from "./types.ts";

export interface Filters {
  include?: RegExp;
  exclude?: RegExp;
  readOnly?: boolean;
}

/** Text the --include/--exclude patterns run against. */
const haystack = (op: Operation) => `${op.key} ${op.tag} ${op.operationId ?? ""}`;

export function filterOperations(operations: Operation[], { include, exclude, readOnly }: Filters): Operation[] {
  return operations.filter(
    (op) =>
      !op.deprecated &&
      (!include || include.test(haystack(op))) &&
      (!exclude || !exclude.test(haystack(op))) &&
      (!readOnly || op.method === "GET" || op.method === "HEAD"),
  );
}

/** Pick without a model: goal matches first, then simple reads, spread across the API's sections. */
export function rankOperations(operations: Operation[], goal: string, limit: number): Operation[] {
  const words = snake(goal).split("_").filter((word) => word.length > 2).map((word) => word.replace(/s$/, ""));
  const score = (op: Operation) => {
    const tokens = snake(`${op.key} ${op.tag} ${op.summary}`).split("_");
    const matches = words.filter((word) => tokens.some((token) => token.startsWith(word))).length;
    return matches * 6 + ({ GET: 3, POST: 2 }[op.method] ?? 1) - op.path.split("/").length * 0.4;
  };
  const remaining = operations.map((op) => ({ op, score: score(op) })).sort((a, b) => b.score - a.score);
  const perTag = new Map<string, number>();
  const picked = new Set<Operation>();
  while (picked.size < limit && remaining.length) {
    let best = 0;
    let bestScore = -Infinity;
    // Sorted by raw score, so once the raw score can't win nothing later can either.
    for (let i = 0; i < remaining.length && remaining[i]!.score > bestScore; i++) {
      const adjusted = remaining[i]!.score - (perTag.get(remaining[i]!.op.tag) ?? 0) * 0.8;
      if (adjusted > bestScore) [best, bestScore] = [i, adjusted];
    }
    const { op } = remaining.splice(best, 1)[0]!;
    perTag.set(op.tag, (perTag.get(op.tag) ?? 0) + 1);
    picked.add(op);
  }
  return operations.filter((op) => picked.has(op));
}
