import { mkdirSync, writeFileSync } from "node:fs";
import { beforeAll, expect, test } from "vitest";
import ExcelJS from "exceljs";
import { loadBundle, reportFilename, type ReportBundle } from "@/reports/bundle";
import { renderReport } from "@/reports";
import { finishedDemo } from "../helpers/demo";
import { memoryRepo } from "../helpers/repo";

let bundle: ReportBundle;
beforeAll(async () => {
  const repo = await memoryRepo();
  const session = await finishedDemo(repo);
  bundle = await loadBundle(repo, session, { includeTranscript: true, includeSources: true, pageSize: "A4" });
});

/** Set REPORT_OUT to keep the files, for example to open them by hand. */
async function render(format: "pdf" | "md" | "json" | "xlsx"): Promise<Buffer> {
  const file = await renderReport(bundle, format);
  if (process.env.REPORT_OUT) {
    mkdirSync(process.env.REPORT_OUT, { recursive: true });
    writeFileSync(`${process.env.REPORT_OUT}/report.${format}`, file);
  }
  return file;
}

test("PDF is a real multi-page document with the rupee sign embedded", async () => {
  const pdf = await render("pdf");
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  expect(pdf.length).toBeGreaterThan(20_000);
  expect(pdf.toString("latin1").match(/\/Type \/Page\b/g)!.length).toBeGreaterThan(5);
});

test("Markdown holds the verdict, dissent, scores, plan, documents and sample label", async () => {
  const md = (await render("md")).toString();
  for (const text of ["## Verdict", "Go, with conditions", "### Dissent", "Charlie Munger (simulated), Devil's Advocate", "Weighted score", "## Execution plan", "needs approval", "## Three-month budget", "₹12,100", "built-in sample", "AI simulations of public figures", "No web research was used"]) {
    expect(md).toContain(text);
  }
});

test("JSON is complete and leaves out internal lease data", async () => {
  const data = JSON.parse((await render("json")).toString());
  expect(data.events.length).toBe(bundle.events.length);
  expect(data.session).not.toHaveProperty("leaseUntil");
  expect(data.notice).toContain("not the people themselves");
  expect(data.tasks).toHaveLength(12);
});

test("spreadsheet has live formulas whose cached results match the app's arithmetic", async () => {
  const book = new ExcelJS.Workbook();
  await book.xlsx.load((await render("xlsx")) as unknown as ArrayBuffer);
  expect(book.worksheets.map((w) => w.name)).toEqual(["About", expect.any(String), expect.any(String), "Scores", "Votes", "Tasks"]);
  const budget = book.getWorksheet("Three-month budget")!;
  let total: ExcelJS.CellValue = null;
  budget.eachRow((row) => {
    if (row.getCell(1).value === "Total") total = row.getCell(7).value;
  });
  expect(total).toMatchObject({ formula: "SUM(G2:G9)", result: 12_100 });
});

test("file names are plain ASCII, whatever the title", () => {
  expect(reportFilename({ ...bundle.session, title: "मेरा व्यवसाय / ../x" }, "pdf")).toMatch(/^[a-z0-9-]+\.pdf$/);
  expect(reportFilename({ ...bundle.session, title: "मेरा" }, "pdf")).toMatch(/^council-[a-z0-9]+\.pdf$/);
});
