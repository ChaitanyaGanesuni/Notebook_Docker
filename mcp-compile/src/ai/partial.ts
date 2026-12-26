/** Read JSON that's still being written: everything so far, including the start of an unfinished string. */
export function partialJson(text: string): any {
  let at = 0;
  let cut = false; // the text ran out, so stop everywhere and keep what we have

  const skip = () => {
    while (/[\s,]/.test(text[at] ?? "")) at++;
  };
  const string = (): string => {
    const start = at++;
    while (at < text.length && text[at] !== '"') {
      const length = text[at] !== "\\" ? 1 : text[at + 1] === "u" ? 6 : 2;
      if (at + length > text.length) break; // half an escape
      at += length;
    }
    if (text[at] === '"') return JSON.parse(text.slice(start, ++at));
    cut = true;
    return JSON.parse(`${text.slice(start, at)}"`);
  };
  const value = (): any => {
    skip();
    if (text[at] === '"') return string();
    if (text[at] === "[") {
      at++;
      const items: unknown[] = [];
      for (skip(); !cut && text[at] !== "]"; skip()) {
        const item = value();
        if (item !== undefined) items.push(item);
      }
      at++;
      return items;
    }
    if (text[at] === "{") {
      at++;
      const result: Record<string, unknown> = {};
      for (skip(); !cut && text[at] === '"'; skip()) {
        const key = string();
        skip();
        if (cut || text[at++] !== ":") break;
        const item = value();
        if (item !== undefined) Object.defineProperty(result, key, { value: item, enumerable: true, configurable: true, writable: true });
      }
      if (text[at] !== "}") cut = true;
      at++;
      return result;
    }
    const [literal] = /^(?:true|false|null|-?\d[\d.eE+-]*)/.exec(text.slice(at, at + 40)) ?? [];
    at += literal?.length ?? 0;
    // A number at the very end may have more digits coming.
    if (!literal || at >= text.length) return void (cut = true);
    try {
      return JSON.parse(literal);
    } catch {
      return void (cut = true);
    }
  };
  return value();
}
