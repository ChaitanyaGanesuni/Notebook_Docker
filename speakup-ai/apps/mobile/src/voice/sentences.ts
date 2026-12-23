/** Turns a stream of text pieces into sentences, so speech can begin before the whole reply has arrived. */
export function createSentenceBuffer() {
  let rest = '';
  const MIN = 12;
  return {
    push(piece: string): string[] {
      rest += piece;
      const out: string[] = [];
      for (;;) {
        // A sentence ends at punctuation followed by a space. Very short ones wait for company: "Yes. Tell me more."
        const end = /[.!?…]["')\]]*\s+(?=\S)/g;
        let cut = -1;
        for (let m = end.exec(rest); m; m = end.exec(rest)) {
          const at = m.index + m[0].length;
          if (at >= MIN && !/\b(?:e\.g|i\.e|Mr|Mrs|Ms|Dr|vs|etc)\.\s+$/i.test(rest.slice(0, at))) {
            cut = at;
            break;
          }
        }
        if (cut < 0) return out;
        out.push(rest.slice(0, cut).trim());
        rest = rest.slice(cut);
      }
    },
    flush(): string[] {
      const last = rest.trim();
      rest = '';
      return last ? [last] : [];
    },
  };
}
