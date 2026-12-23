import type { Block } from "./blocks";

/** Model text must not be able to add headings, links or HTML of its own to the report. */
const inline = (text: string) =>
  text
    .replace(/\s*\n\s*/g, " ")
    .replace(/[\\`*_[\]<>|]/g, "\\$&")
    .replace(/^(\s*)([#+-]|\d+[.)])(\s)/, "$1\\$2$3");

export function toMarkdown(blocks: Block[]): string {
  const out = blocks.map((block): string => {
    switch (block.type) {
      case "title":
        return `# ${inline(block.text)}\n\n${inline(block.subtitle)}`;
      case "heading":
        return `${"#".repeat(block.level + 1)} ${inline(block.text)}`;
      case "paragraph":
        return block.tone === "strong" ? `**${inline(block.text)}**` : block.tone === "muted" ? `_${inline(block.text)}_` : inline(block.text);
      case "bullets":
        return block.items.map((i) => `- ${inline(i)}`).join("\n");
      case "table": {
        const row = (cells: string[]) => `| ${block.columns.map((_, i) => inline(cells[i] ?? "")).join(" | ")} |`;
        return [row(block.columns), `| ${block.columns.map(() => "---").join(" | ")} |`, ...block.rows.map(row)].join("\n");
      }
      case "quote":
        return `**${inline(block.by)}**\n\n> ${inline(block.text)}`;
      case "code": {
        const longest = Math.max(2, ...[...block.text.matchAll(/`+/g)].map((m) => m[0].length));
        const fence = "`".repeat(longest + 1);
        return `${fence}${block.language.replace(/[^a-z0-9+#-]/gi, "")}\n${block.text}\n${fence}`;
      }
      case "links":
        return block.items.map((l) => `- ${inline(l.label)}\n  <${encodeURI(decodeURI(safeUrl(l.url)))}>\n  ${inline(l.detail)}`).join("\n");
    }
  });
  return `${out.join("\n\n")}\n`;
}

function safeUrl(url: string): string {
  try {
    const parsed = new URL(url);
    decodeURI(parsed.href);
    return /^https?:$/.test(parsed.protocol) ? parsed.href : "about:blank";
  } catch {
    return "about:blank";
  }
}
