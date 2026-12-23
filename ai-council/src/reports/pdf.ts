import { create, type Font } from "fontkit";
import { readFileSync } from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { Block } from "./blocks";

const INK = "#1b2230";
const MUTED = "#5d6678";
const GOLD = "#8a6420";
const RULE = "#d5d9e0";
const MARGIN = 54;

const fontFile = (name: string) => path.join(process.cwd(), "assets", "fonts", name);
let glyphs: Font | null = null;

const SUBSTITUTES: Record<string, string> = {
  "→": "->", "←": "<-", "↔": "<->", "↓": "v", "↑": "^", "▶": ">", "▼": "v", "►": ">",
  "─": "-", "━": "-", "│": "|", "┃": "|", "┌": "+", "┐": "+", "└": "+", "┘": "+", "├": "+", "┤": "+", "┬": "+", "┴": "+", "┼": "+",
  "═": "=", "║": "|", "╔": "+", "╗": "+", "╚": "+", "╝": "+", "☐": "[ ]", "☑": "[x]", "✓": "[x]", "✔": "[x]", "✗": "[ ]", "≈": "~", "≤": "<=", "≥": ">=",
};

/**
 * Renders the report as a PDF. The bundled font covers Latin, Cyrillic, Greek
 * and Devanagari. Characters outside it are replaced and the document says so,
 * pointing to the browser's own print view, which can show every script.
 */
export function toPdf(blocks: Block[], pageSize: "A4" | "LETTER"): Promise<Buffer> {
  glyphs ??= create(readFileSync(fontFile("NotoSans-Regular.ttf"))) as Font;
  const font = glyphs;
  let missing = false;
  const clean = (text: string) => {
    let out = "";
    for (const char of text) {
      const code = char.codePointAt(0)!;
      if (code === 10 || font.hasGlyphForCodePoint(code)) out += char;
      else if (SUBSTITUTES[char]) out += SUBSTITUTES[char];
      // Joiners, variation selectors and emoji are decoration. Letters are not.
      else if (/\p{L}|\p{N}/u.test(char)) {
        out += "?";
        missing = true;
      }
    }
    return out;
  };

  const title = blocks.find((b) => b.type === "title");
  const doc = new PDFDocument({
    size: pageSize,
    margins: { top: MARGIN, bottom: MARGIN + 10, left: MARGIN, right: MARGIN },
    bufferPages: true,
    info: { Title: title?.type === "title" ? title.text : "AI Council report", Creator: "AI Council" },
  });
  const chunks: Buffer[] = [];
  const finished = new Promise<Buffer>((resolve, reject) => {
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  doc.registerFont("body", fontFile("NotoSans-Regular.ttf"));
  doc.registerFont("bold", fontFile("NotoSans-Bold.ttf"));

  const width = doc.page.width - MARGIN * 2;
  const bottom = () => doc.page.height - doc.page.margins.bottom;
  const room = (needed: number) => {
    if (doc.y + needed > bottom()) doc.addPage();
  };
  const at = (font: string, size: number, color = INK) => doc.font(font).fontSize(size).fillColor(color);

  for (const block of blocks) {
    doc.x = MARGIN;
    switch (block.type) {
      case "title":
        at("bold", 9, GOLD).text("AI COUNCIL", { characterSpacing: 2 });
        doc.moveDown(0.6);
        at("bold", 22).text(clean(block.text), { lineGap: 2 });
        at("body", 10, MUTED).text(clean(block.subtitle));
        doc.moveDown(1);
        break;
      case "heading": {
        const size = [0, 16, 12.5, 11][block.level];
        // Keep a heading together with at least two lines of what follows it.
        room(block.level === 1 ? 120 : size * 4.5);
        if (block.level === 1 && doc.y > MARGIN + 4) {
          doc.moveDown(0.8);
          doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + width, doc.y).lineWidth(0.7).strokeColor(RULE).stroke();
          doc.moveDown(0.6);
        } else doc.moveDown(0.5);
        at("bold", size).text(clean(block.text));
        doc.moveDown(0.3);
        break;
      }
      case "paragraph":
        if (block.tone === "muted") at("body", 9, MUTED);
        else at(block.tone === "strong" ? "bold" : "body", 10.5);
        doc.text(clean(block.text), { lineGap: 2.5 });
        doc.moveDown(0.5);
        break;
      case "bullets":
        for (const item of block.items) {
          at("body", 10.5);
          room(16);
          const y = doc.y;
          doc.text("•", MARGIN + 4, y, { lineBreak: false });
          doc.text(clean(item), MARGIN + 18, y, { width: width - 18, lineGap: 2 });
          doc.moveDown(0.15);
        }
        doc.moveDown(0.4);
        break;
      case "quote":
        room(44);
        at("bold", 9.5, GOLD).text(clean(block.by), MARGIN + 12, doc.y, { width: width - 12 });
        at("body", 10.5).text(clean(block.text), MARGIN + 12, doc.y, { width: width - 12, lineGap: 2.5 });
        doc.moveDown(0.6);
        break;
      case "code": {
        const text = clean(block.text.replace(/\t/g, "  "));
        // Courier keeps diagrams aligned but only has Western characters.
        const western = /^[\x20-\x7e\n]*$/.test(text);
        for (const line of text.split("\n")) {
          doc.font(western ? "Courier" : "body").fontSize(8).fillColor(INK);
          room(11);
          doc.text(line || " ", MARGIN + 8, doc.y, { width: width - 8, lineGap: 1 });
        }
        doc.moveDown(0.6);
        break;
      }
      case "table":
        drawTable(block.columns, block.rows);
        break;
      case "links":
        for (const link of block.items) {
          room(40);
          at("bold", 10).text(clean(link.label), MARGIN, doc.y, { width });
          at("body", 8.5, "#1f5f8a").text(link.url, { width, link: /^https?:/.test(link.url) ? link.url : undefined, underline: false });
          at("body", 8.5, MUTED).text(clean(link.detail), { width });
          doc.moveDown(0.5);
        }
        break;
    }
  }

  function drawTable(columns: string[], rows: string[][]): void {
    const size = columns.length > 5 ? 8 : 9;
    const pad = 5;
    const cell = (row: string[], i: number) => clean(row[i] ?? "");
    // Width follows content, within limits, so short columns do not waste space.
    const weights = columns.map((c, i) => Math.min(38, Math.max(8, c.length * 1.3, ...rows.map((r) => Math.min(38, Math.sqrt((r[i] ?? "").length) * 4.2)))));
    const total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / total) * width);

    const drawRow = (row: string[], header: boolean) => {
      doc.font(header ? "bold" : "body").fontSize(size);
      const height = Math.max(...columns.map((_, i) => doc.heightOfString(cell(row, i) || " ", { width: widths[i] - pad * 2, lineGap: 1 }))) + pad * 2;
      if (doc.y + height > bottom() && doc.y > MARGIN + 1) {
        doc.addPage();
        if (!header) drawRow(columns, true);
        doc.font(header ? "bold" : "body").fontSize(size);
      }
      const y = doc.y;
      if (header) doc.rect(MARGIN, y, width, height).fill("#eef1f5");
      let x = MARGIN;
      columns.forEach((_, i) => {
        doc.fillColor(INK).text(cell(row, i), x + pad, y + pad, { width: widths[i] - pad * 2, height: bottom() - y - pad, lineGap: 1 });
        x += widths[i];
      });
      doc.moveTo(MARGIN, y + height).lineTo(MARGIN + width, y + height).lineWidth(0.5).strokeColor(RULE).stroke();
      doc.x = MARGIN;
      doc.y = Math.min(y + height, bottom());
    };
    drawRow(columns, true);
    for (const row of rows) drawRow(row, false);
    doc.moveDown(0.8);
  }

  if (missing) {
    doc.moveDown(1);
    at("body", 9, MUTED).text("Some characters could not be shown in this PDF and appear as question marks. Use Print in the app to save a version with every script.", MARGIN, doc.y, { width });
  }
  const pages = doc.bufferedPageRange();
  for (let i = pages.start; i < pages.start + pages.count; i++) {
    doc.switchToPage(i);
    doc.page.margins.bottom = 0;
    at("body", 8, MUTED).text(`Page ${i + 1} of ${pages.count}`, MARGIN, doc.page.height - 36, { width, align: "right", lineBreak: false });
  }
  doc.end();
  return finished;
}
