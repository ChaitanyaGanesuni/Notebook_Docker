import type { BudgetContent, ProjectionContent } from "./schemas";

/**
 * All money arithmetic happens here, in code. Models supply inputs only,
 * because language models make mistakes when they add up long columns.
 */

const cents = (n: number) => Math.round(n * 100) / 100;

export interface BudgetSummary {
  lines: { cost: number; total: number }[];
  oneTime: number;
  monthly: number;
  total: number;
  essentialTotal: number;
  /** Money left from the available budget. Negative means over budget. */
  remaining: number | null;
  byCategory: { category: string; total: number }[];
}

export function summariseBudget(budget: BudgetContent): BudgetSummary {
  const categories = new Map<string, number>();
  let oneTime = 0;
  let monthly = 0;
  let essentialTotal = 0;
  const lines = budget.lines.map((line) => {
    const cost = cents(line.quantity * line.unit_cost);
    const total = cents(line.frequency === "monthly" ? cost * budget.months : cost);
    if (line.frequency === "monthly") monthly += cost;
    else oneTime += cost;
    if (line.essential) essentialTotal += total;
    categories.set(line.category, (categories.get(line.category) ?? 0) + total);
    return { cost, total };
  });
  const total = cents(lines.reduce((sum, l) => sum + l.total, 0));
  return {
    lines,
    oneTime: cents(oneTime),
    monthly: cents(monthly),
    total,
    essentialTotal: cents(essentialTotal),
    remaining: budget.available === null ? null : cents(budget.available - total),
    byCategory: [...categories.entries()].map(([category, sum]) => ({ category, total: cents(sum) })).sort((a, b) => b.total - a.total),
  };
}

export type ScenarioName = keyof ProjectionContent["scenarios"];
export const SCENARIO_LABELS: Record<ScenarioName, string> = { worst: "Worst case", expected: "Expected", best: "Best case" };

export interface ProjectionMonth {
  month: number;
  units: number;
  revenue: number;
  variableCosts: number;
  fixedCosts: number;
  profit: number;
  /** Running total including the startup cost. */
  cash: number;
}

export interface ProjectionResult {
  months: ProjectionMonth[];
  totalRevenue: number;
  totalProfit: number;
  /** First month in which the running total is no longer negative. */
  paybackMonth: number | null;
  /** The deepest the running total falls: how much money must be available. */
  lowestCash: number;
  /** Units a month needed to cover fixed costs. Null when each sale loses money. */
  breakEvenUnits: number | null;
}

export function projectScenario(input: ProjectionContent["scenarios"][ScenarioName], months: number): ProjectionResult {
  const rows: ProjectionMonth[] = [];
  let cash = -input.startup_cost;
  let lowestCash = cash;
  let demand = input.units_first_month;
  for (let month = 1; month <= months; month++) {
    const units = Math.floor(Math.max(0, Math.min(demand, input.max_units ?? Infinity)) + 1e-9);
    const revenue = cents(units * input.price);
    const variableCosts = cents(units * input.variable_cost);
    const profit = cents(revenue - variableCosts - input.fixed_costs);
    cash = cents(cash + profit);
    lowestCash = Math.min(lowestCash, cash);
    rows.push({ month, units, revenue, variableCosts, fixedCosts: cents(input.fixed_costs), profit, cash });
    demand *= 1 + input.monthly_growth_percent / 100;
  }
  // Paid back only if the total stays at or above zero from then on.
  let paybackMonth: number | null = null;
  for (let i = rows.length - 1; i >= 0 && rows[i].cash >= 0; i--) paybackMonth = rows[i].month;
  const margin = input.price - input.variable_cost;
  return {
    months: rows,
    totalRevenue: cents(rows.reduce((s, r) => s + r.revenue, 0)),
    totalProfit: cents(rows.reduce((s, r) => s + r.profit, 0) - input.startup_cost),
    paybackMonth,
    lowestCash,
    breakEvenUnits: margin > 0 ? Math.ceil(input.fixed_costs / margin) : null,
  };
}

export function formatMoney(value: number, currency: string): string {
  const code = currency.trim().toUpperCase();
  const locale = code === "INR" ? "en-IN" : "en-US";
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency: code, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString(locale)}`;
  }
}
