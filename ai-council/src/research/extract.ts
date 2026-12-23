const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rupee: "₹", ndash: "–", mdash: "—", hellip: "…" };

function decodeEntities(value: string): string {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] !== "#") return ENTITIES[code.toLowerCase()] ?? whole;
    const n = code[1].toLowerCase() === "x" ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : "";
  });
}

export function stripHtml(html: string): string {
  return decodeEntities(html.replace(/<[^>]+>/g, "")).replace(/\s+/g, " ").trim();
}

/** Readable text of a page: scripts, navigation and hidden elements removed, one block per line. */
export function pageText(html: string): string {
  const body = html
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|nav|footer|header|aside|form|template|iframe)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<([a-z]+)\b[^>]*(?:\bhidden\b|aria-hidden=["']true["']|display:\s*none|visibility:\s*hidden)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<\/?(p|div|li|h[1-6]|tr|section|article|br|td|th|ul|ol|table)\b[^>]*>/gi, "\n");
  return decodeEntities(body.replace(/<[^>]+>/g, " "))
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line.length > 30)
    .join("\n");
}

export function publishedDate(html: string): string | null {
  const patterns = [
    /<meta[^>]+(?:property|name|itemprop)=["'](?:article:published_time|datePublished|date|dc\.date|og:published_time)["'][^>]+content=["']([^"']+)["']/i,
    /<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name|itemprop)=["'](?:article:published_time|datePublished|date|dc\.date)["']/i,
    /"datePublished"\s*:\s*"([^"]+)"/i,
    /<time[^>]+datetime=["']([^"']+)["']/i,
  ];
  for (const pattern of patterns) {
    const time = Date.parse(pattern.exec(html)?.[1] ?? "");
    if (!Number.isNaN(time) && time < Date.now() + 86_400_000) return new Date(time).toISOString().slice(0, 10);
  }
  return null;
}

const STOP = new Set("a an and are as at be by for from has how in is it of on or that the to was what when which who will with vs best top".split(" "));

/** The passages of a page that share the most distinct words with the query, in page order. */
export function relevantPassages(text: string, query: string, maxLength: number): string {
  const terms = [...new Set(query.toLowerCase().match(/[\p{L}\p{N}]{2,}/gu) ?? [])].filter((t) => !STOP.has(t));
  const scored = text.split("\n").map((line, index) => {
    const lower = line.toLowerCase();
    const hits = terms.filter((t) => lower.includes(t)).length;
    return { line, index, score: hits + (/\d/.test(line) ? 0.5 : 0) };
  });
  const chosen: typeof scored = [];
  let length = 0;
  for (const entry of [...scored].sort((a, b) => b.score - a.score || a.index - b.index)) {
    if (entry.score < 1 && chosen.length > 0) break;
    const room = maxLength - length;
    if (room < 80) break;
    const line = entry.line.length > room ? `${entry.line.slice(0, room - 1)}…` : entry.line;
    chosen.push({ ...entry, line });
    length += line.length + 1;
  }
  return chosen
    .sort((a, b) => a.index - b.index)
    .map((e) => e.line)
    .join("\n");
}
