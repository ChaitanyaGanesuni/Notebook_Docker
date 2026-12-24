import ExcelJS from "exceljs";
import type { EventOf } from "@/database/records";
import { SCENARIO_LABELS, projectScenario, summariseBudget, type ScenarioName } from "@/execution/finance";
import type { BudgetContent, ProjectionContent } from "@/execution/schemas";
import { EXPORT_NOTE, exportName } from "@/lib/simulation";
import { VOTE_LABELS } from "@/lib/types";
import type { ReportBundle } from "./bundle";

const HEADER: Partial<ExcelJS.Fill> = { type: "pattern", pattern: "solid", fgColor: { argb: "FF16202F" } } as ExcelJS.FillPattern;
const INPUT_COLOR = "FF1F4FA3";

/** Text starting with these can run as a formula in some spreadsheet apps when a file is re-saved as CSV. */
const safe = (value: string) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

/**
 * A workbook with live formulas. Change a blue input and every total follows.
 * Cached results come from the same code the app uses, so previews on phones
 * that do not calculate still show the right numbers.
 */
export async function toXlsx(bundle: ReportBundle): Promise<Buffer> {
  const book = new ExcelJS.Workbook();
  book.creator = "AI Council";
  const { session, events, tasks, deliverables, agents } = bundle;

  const about = book.addWorksheet("About");
  about.columns = [{ width: 24 }, { width: 100 }];
  about.addRows([
    ["Decision", safe(session.title)],
    ["Verdict", safe(session.verdict?.headline ?? "Not finished")],
    ["Exported", new Date().toISOString().slice(0, 10)],
    ["Note", session.isDemo ? "This is the built-in sample. It was written in advance, not by an AI model." : "Figures are estimates written by AI models. Check them before you spend money."],
    ["Council", EXPORT_NOTE],
    ["Colours", "Blue numbers are inputs you can change. Black numbers are formulas."],
  ]);
  about.getColumn(1).font = { bold: true };
  about.getColumn(2).alignment = { wrapText: true, vertical: "top" };

  for (const d of deliverables) {
    if (d.content.kind === "budget") addBudget(book, d.title, d.content.data);
    if (d.content.kind === "projection") addProjection(book, d.title, d.content.data);
  }

  const verdict = events.find((e): e is EventOf<"verdict"> => e.type === "verdict");
  if (verdict) {
    const { scoreboard, tally } = verdict.payload;
    const criteria = session.config.criteria;
    const sheet = book.addWorksheet("Scores");
    header(sheet, ["Criterion", "Weight", ...scoreboard.options.map((o) => `${o.optionId}. ${safe(o.title)}`)], [26, 10, ...scoreboard.options.map(() => 26)]);
    for (const c of criteria) {
      const row = sheet.addRow([safe(c.label), c.weight, ...scoreboard.options.map((o) => o.criteria.find((x) => x.criterionId === c.id)?.mean ?? null)]);
      for (let i = 2; i <= scoreboard.options.length + 2; i++) row.getCell(i).font = { color: { argb: INPUT_COLOR } };
    }
    const last = criteria.length + 1;
    const total = sheet.addRow(["Weighted score", null]);
    scoreboard.options.forEach((o, i) => {
      const col = sheet.getColumn(i + 3).letter;
      total.getCell(i + 3).value = {
        formula: `IFERROR(ROUND(SUMPRODUCT($B$2:$B$${last},${col}2:${col}${last})/SUMPRODUCT($B$2:$B$${last},--ISNUMBER(${col}2:${col}${last})),1),"")`,
        result: o.total ?? "",
      };
    });
    total.font = { bold: true };
    sheet.addRow([]);
    sheet.addRow([scoreboard.method]);

    const votes = book.addWorksheet("Votes");
    header(votes, ["Member", "Role", "Vote", "Confidence", "Reason", "Conditions"], [30, 22, 26, 12, 70, 60]);
    for (const v of tally.votes) {
      const agent = agents.get(v.agentId);
      votes.addRow([safe(agent ? exportName(agent) : v.agentId), safe(agent?.role ?? ""), VOTE_LABELS[v.vote], v.confidence, safe(v.reason), safe(v.conditions.join(" "))]);
    }
    votes.getColumn(4).numFmt = "0%";
    wrap(votes);
  }

  if (tasks.length) {
    const sheet = book.addWorksheet("Tasks");
    header(sheet, ["Task", "What to do", "Priority", "Owner", "Status", "Due", "Done", "Waits for", "Approval", "Finished when"], [36, 60, 11, 18, 13, 12, 8, 36, 16, 40]);
    const names = new Map(tasks.map((t) => [t.id, t.name]));
    for (const t of tasks) {
      sheet.addRow([
        safe(t.name), safe(t.description), t.priority, safe(t.owner), t.status.replace("_", " "),
        t.deadline ? new Date(`${t.deadline}T00:00:00Z`) : null, t.progress / 100,
        safe(t.dependsOn.map((id) => names.get(id)).filter(Boolean).join("; ")),
        t.externalAction ? (t.approvedAt ? "Approved" : "Needs approval") : "",
        safe(t.successCheck),
      ]);
    }
    sheet.getColumn(6).numFmt = "yyyy-mm-dd";
    sheet.getColumn(7).numFmt = "0%";
    wrap(sheet);
  }

  return Buffer.from(await book.xlsx.writeBuffer());
}

function sheetName(book: ExcelJS.Workbook, wanted: string): string {
  const base = wanted.replace(/[\\/?*[\]:']/g, " ").replace(/\s+/g, " ").trim().slice(0, 28) || "Sheet";
  let name = base;
  for (let i = 2; book.getWorksheet(name); i++) name = `${base.slice(0, 26)} ${i}`;
  return name;
}

function header(sheet: ExcelJS.Worksheet, titles: string[], widths: number[]): void {
  sheet.columns = widths.map((width) => ({ width }));
  const row = sheet.addRow(titles);
  row.eachCell((cell) => {
    cell.fill = HEADER as ExcelJS.Fill;
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.alignment = { wrapText: true, vertical: "middle" };
  });
  sheet.views = [{ state: "frozen", ySplit: 1 }];
}

function wrap(sheet: ExcelJS.Worksheet): void {
  sheet.eachRow((row, n) => {
    if (n > 1) row.alignment = { wrapText: true, vertical: "top" };
  });
}

function moneyFormat(currency: string): string {
  const code = currency.trim().toUpperCase();
  const symbol = { INR: "₹", USD: "$", EUR: "€", GBP: "£" }[code];
  return symbol ? `"${symbol}"#,##0.00;[Red]-"${symbol}"#,##0.00` : `#,##0.00;[Red]-#,##0.00`;
}

function addBudget(book: ExcelJS.Workbook, title: string, budget: BudgetContent): void {
  const sheet = book.addWorksheet(sheetName(book, title));
  const money = moneyFormat(budget.currency);
  const summary = summariseBudget(budget);
  header(sheet, ["Item", "Category", "How often", "Quantity", `Unit cost (${budget.currency})`, "Cost", "Total", "Essential", "Where the price comes from"], [36, 18, 12, 10, 16, 14, 14, 11, 60]);
  const first = 2;
  const last = first + budget.lines.length - 1;
  const monthsCell = `$G$${last + 2}`;
  budget.lines.forEach((l, i) => {
    const r = first + i;
    const row = sheet.addRow([safe(l.item), safe(l.category), l.frequency === "monthly" ? "Monthly" : "One time", l.quantity, l.unit_cost, null, null, l.essential ? "Yes" : "No", safe(l.basis)]);
    row.getCell(4).font = row.getCell(5).font = { color: { argb: INPUT_COLOR } };
    row.getCell(6).value = { formula: `D${r}*E${r}`, result: summary.lines[i].cost };
    row.getCell(7).value = { formula: `IF(C${r}="Monthly",F${r}*${monthsCell},F${r})`, result: summary.lines[i].total };
  });
  for (const col of [5, 6, 7]) sheet.getColumn(col).numFmt = money;
  wrap(sheet);

  sheet.addRow([]);
  const add = (label: string, value: ExcelJS.CellValue, input = false, format = money) => {
    const row = sheet.addRow([label]);
    row.getCell(7).value = value;
    row.getCell(7).numFmt = format;
    row.font = { bold: true };
    if (input) row.getCell(7).font = { bold: true, color: { argb: INPUT_COLOR } };
    return row.number;
  };
  add("Months covered", budget.months, true, "0");
  add("One-time costs", { formula: `SUMIF(C${first}:C${last},"One time",F${first}:F${last})`, result: summary.oneTime });
  add("Monthly costs", { formula: `SUMIF(C${first}:C${last},"Monthly",F${first}:F${last})`, result: summary.monthly });
  const total = add("Total", { formula: `SUM(G${first}:G${last})`, result: summary.total });
  if (budget.available !== null) {
    const available = add("Money available", budget.available, true);
    add("Left over", { formula: `G${available}-G${total}`, result: summary.remaining! });
  }
  notes(sheet, budget.assumptions);
}

function addProjection(book: ExcelJS.Workbook, title: string, projection: ProjectionContent): void {
  const sheet = book.addWorksheet(sheetName(book, title));
  const money = moneyFormat(projection.currency);
  const names = Object.keys(projection.scenarios) as ScenarioName[];
  header(sheet, [`Inputs (${projection.currency}, per ${safe(projection.unit)})`, ...names.map((n) => SCENARIO_LABELS[n])], [38, 18, 18, 18, 18, 18, 18, 18]);

  const inputs: [string, keyof ProjectionContent["scenarios"]["worst"], string][] = [
    ["Price", "price", money],
    ["Units in month 1", "units_first_month", "0.##"],
    ["Growth each month", "monthly_growth_percent", "0.0%"],
    ["Most units a month (blank = no limit)", "max_units", "0.##"],
    ["Cost to deliver one unit", "variable_cost", money],
    ["Fixed costs each month", "fixed_costs", money],
    ["Startup cost", "startup_cost", money],
  ];
  const rowOf: Record<string, number> = {};
  for (const [label, key, format] of inputs) {
    const row = sheet.addRow([
      label,
      ...names.map((n) => {
        const value = projection.scenarios[n][key] as number | null;
        return key === "monthly_growth_percent" ? (value as number) / 100 : value;
      }),
    ]);
    rowOf[key] = row.number;
    for (let i = 2; i <= 4; i++) {
      row.getCell(i).numFmt = format;
      row.getCell(i).font = { color: { argb: INPUT_COLOR } };
    }
  }

  names.forEach((name, index) => {
    const col = ["B", "C", "D"][index];
    const input = (key: string) => `$${col}$${rowOf[key]}`;
    const result = projectScenario(projection.scenarios[name], projection.months);
    sheet.addRow([]);
    const heading = sheet.addRow([SCENARIO_LABELS[name]]);
    heading.font = { bold: true, size: 12 };
    const head = sheet.addRow(["Month", "Units", "Revenue", "Delivery costs", "Fixed costs", "Profit", "Running total"]);
    head.font = { bold: true };
    const start = head.number + 1;
    result.months.forEach((m, i) => {
      const r = start + i;
      const row = sheet.addRow([m.month]);
      const demand = `${input("units_first_month")}*(1+${input("monthly_growth_percent")})^(A${r}-1)`;
      row.getCell(2).value = { formula: `ROUNDDOWN(MAX(0,MIN(${demand},IF(${input("max_units")}="",1E+99,${input("max_units")})))+0.000000001,0)`, result: m.units };
      row.getCell(3).value = { formula: `B${r}*${input("price")}`, result: m.revenue };
      row.getCell(4).value = { formula: `B${r}*${input("variable_cost")}`, result: m.variableCosts };
      row.getCell(5).value = { formula: input("fixed_costs"), result: m.fixedCosts };
      row.getCell(6).value = { formula: `C${r}-D${r}-E${r}`, result: m.profit };
      row.getCell(7).value = { formula: i === 0 ? `F${r}-${input("startup_cost")}` : `G${r - 1}+F${r}`, result: m.cash };
      for (let c = 3; c <= 7; c++) row.getCell(c).numFmt = money;
    });
    const end = start + result.months.length - 1;
    const totals = sheet.addRow(["Total", null, null, null, null, null, null]);
    for (const [c, key] of [[3, "totalRevenue"]] as const) totals.getCell(c).value = { formula: `SUM(C${start}:C${end})`, result: result[key] };
    totals.getCell(7).value = { formula: `G${end}`, result: result.totalProfit };
    for (let c = 3; c <= 7; c++) totals.getCell(c).numFmt = money;
    totals.font = { bold: true };
    sheet.addRow([safe(projection.scenarios[name].rationale)]);
  });
  notes(sheet, projection.assumptions);
}

function notes(sheet: ExcelJS.Worksheet, items: string[]): void {
  if (!items.length) return;
  sheet.addRow([]);
  sheet.addRow(["Assumptions"]).font = { bold: true };
  for (const item of items) sheet.addRow([safe(item)]);
}
