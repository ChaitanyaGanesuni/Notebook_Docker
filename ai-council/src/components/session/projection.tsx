"use client";

import { useEffect, useRef, useState } from "react";
import { formatMoney, projectScenario, SCENARIO_LABELS, type ProjectionResult, type ScenarioName } from "@/execution/finance";
import type { ProjectionContent } from "@/execution/schemas";

const NAMES: ScenarioName[] = ["worst", "expected", "best"];
const COLOR: Record<ScenarioName, string> = { worst: "var(--color-chart-worst)", expected: "var(--color-chart-expected)", best: "var(--color-chart-best)" };

function short(value: number, currency: string): string {
  const code = currency.trim().toUpperCase();
  try {
    return new Intl.NumberFormat(code === "INR" ? "en-IN" : "en-US", { style: "currency", currency: code, notation: "compact", maximumFractionDigits: 1 }).format(value);
  } catch {
    return `${currency} ${new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(value)}`;
  }
}

/** Round steps of 1, 2 or 5 that cover the range and always include zero. */
export function niceTicks(min: number, max: number, count = 5): number[] {
  const low = Math.min(0, min);
  const high = Math.max(0, max);
  const raw = (high - low || 1) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let v = Math.floor(low / step); v <= Math.ceil(high / step); v++) ticks.push(v * step);
  return ticks;
}

export function Projection({ data }: { data: ProjectionContent }) {
  const results = Object.fromEntries(NAMES.map((n) => [n, projectScenario(data.scenarios[n], data.months)])) as Record<ScenarioName, ProjectionResult>;
  const money = (n: number) => formatMoney(n, data.currency);
  const inputs: [string, (n: ScenarioName) => string][] = [
    [`Price per ${data.unit}`, (n) => money(data.scenarios[n].price)],
    ["Sold in month 1", (n) => String(data.scenarios[n].units_first_month)],
    ["Monthly growth", (n) => `${data.scenarios[n].monthly_growth_percent}%`],
    ["Cost to deliver one", (n) => money(data.scenarios[n].variable_cost)],
    ["Fixed costs a month", (n) => money(data.scenarios[n].fixed_costs)],
    ["Start-up cost", (n) => money(data.scenarios[n].startup_cost)],
  ];
  const outputs: [string, (n: ScenarioName) => string][] = [
    [`Profit after ${data.months} months`, (n) => money(results[n].totalProfit)],
    ["Most money you must put in", (n) => money(Math.max(0, -results[n].lowestCash))],
    ["Paid back in", (n) => (results[n].paybackMonth ? `Month ${results[n].paybackMonth}` : "Not in this period")],
    ["Break-even sales a month", (n) => (results[n].breakEvenUnits === null ? "Never: each sale loses money" : String(results[n].breakEvenUnits))],
  ];
  return (
    <div className="space-y-8">
      <figure>
        <figcaption className="mb-1 font-semibold">Running total of cash, including the start-up cost</figcaption>
        <CashChart results={results} currency={data.currency} />
      </figure>
      <Comparison title="Result" rows={outputs} />
      <Comparison title="What was assumed" rows={inputs} />
      <div className="space-y-3">
        {NAMES.map((n) => (
          <p key={n} className="prose-line">
            <span className="font-semibold">{SCENARIO_LABELS[n]}:</span> <span className="text-soft">{data.scenarios[n].rationale}</span>
          </p>
        ))}
      </div>
      <details>
        <summary className="inline-flex min-h-10 list-none items-center text-sm font-medium text-cyan">Month by month</summary>
        <div className="overflow-x-auto">
          <table className="w-full min-w-130 text-right text-sm tabular-nums">
            <thead className="text-faint">
              <tr>
                <th className="py-1.5 text-left font-medium">Month</th>
                {NAMES.map((n) => (
                  <th key={n} className="py-1.5 pl-3 font-medium">
                    {SCENARIO_LABELS[n]}: profit, total
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {results.expected.months.map((_, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="py-1.5 text-left">{i + 1}</td>
                  {NAMES.map((n) => (
                    <td key={n} className="py-1.5 pl-3">
                      {money(results[n].months[i].profit)}, {money(results[n].months[i].cash)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

function Comparison({ title, rows }: { title: string; rows: [string, (n: ScenarioName) => string][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-90 text-sm tabular-nums">
        <caption className="mb-1 text-left text-base font-semibold">{title}</caption>
        <thead className="text-faint">
          <tr>
            <th className="py-1.5 text-left font-medium" />
            {NAMES.map((n) => (
              <th key={n} className="py-1.5 pl-3 text-right font-medium">
                {SCENARIO_LABELS[n]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-t border-line align-top">
              <th scope="row" className="py-2 pr-2 text-left font-normal text-soft">
                {label}
              </th>
              {NAMES.map((n) => (
                <td key={n} className="py-2 pl-3 text-right">
                  {value(n)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const HEIGHT = 250;
const PAD = { top: 12, right: 12, bottom: 26, left: 56 };

function CashChart({ results, currency }: { results: Record<ScenarioName, ProjectionResult>; currency: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(560);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const months = results.expected.months.length;
  const all = NAMES.flatMap((n) => results[n].months.map((m) => m.cash));
  const ticks = niceTicks(Math.min(...all), Math.max(...all));
  const [low, high] = [ticks[0], ticks[ticks.length - 1]];
  const x = (i: number) => PAD.left + (i / Math.max(1, months - 1)) * (width - PAD.left - PAD.right);
  const y = (v: number) => PAD.top + (1 - (v - low) / (high - low || 1)) * (HEIGHT - PAD.top - PAD.bottom);
  const every = Math.ceil(months / (width < 420 ? 6 : 12));
  const pick = (clientX: number) => {
    const left = box.current!.getBoundingClientRect().left;
    const at = ((clientX - left - PAD.left) / (width - PAD.left - PAD.right)) * (months - 1);
    setActive(Math.max(0, Math.min(months - 1, Math.round(at))));
  };

  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-soft">
        {NAMES.map((n) => (
          <li key={n} className="flex items-center gap-2">
            <span className="h-0.5 w-4 rounded" style={{ background: COLOR[n] }} />
            {SCENARIO_LABELS[n]} <span className="tabular-nums text-ink">{short(results[n].months[active ?? months - 1].cash, currency)}</span>
          </li>
        ))}
        <li className="text-faint">in month {(active ?? months - 1) + 1}</li>
      </ul>
      <div
        ref={box}
        role="img"
        tabIndex={0}
        aria-label={`Line chart of cash over ${months} months. ${NAMES.map((n) => `${SCENARIO_LABELS[n]} ends at ${formatMoney(results[n].months[months - 1].cash, currency)}`).join(". ")}. Use the arrow keys to read each month.`}
        className="touch-pan-y"
        onPointerMove={(e) => pick(e.clientX)}
        onPointerDown={(e) => pick(e.clientX)}
        onPointerLeave={() => setActive(null)}
        onBlur={() => setActive(null)}
        onKeyDown={(e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
          e.preventDefault();
          setActive((a) => Math.max(0, Math.min(months - 1, (a ?? (e.key === "ArrowRight" ? -1 : months)) + (e.key === "ArrowRight" ? 1 : -1))));
        }}
      >
        <svg width={width} height={HEIGHT} className="block" aria-hidden="true">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} stroke={t === 0 ? "var(--color-faint)" : "var(--color-line)"} strokeWidth="1" />
              <text x={PAD.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="12" fill="var(--color-faint)">
                {short(t, currency)}
              </text>
            </g>
          ))}
          {results.expected.months.map((_, i) =>
            i % every === 0 ? (
              <text key={i} x={x(i)} y={HEIGHT - 8} textAnchor="middle" fontSize="12" fill="var(--color-faint)">
                {i + 1}
              </text>
            ) : null,
          )}
          {active !== null && <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--color-line-strong)" strokeWidth="1" />}
          {NAMES.map((n) => (
            <path key={n} d={results[n].months.map((m, i) => `${i ? "L" : "M"}${x(i)} ${y(m.cash)}`).join("")} fill="none" stroke={COLOR[n]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
          ))}
          {NAMES.map((n) => {
            const i = active ?? months - 1;
            return <circle key={n} cx={x(i)} cy={y(results[n].months[i].cash)} r="4.5" fill={COLOR[n]} stroke="var(--color-panel)" strokeWidth="2" />;
          })}
        </svg>
      </div>
      <p className="text-center text-xs text-faint">Month</p>
    </div>
  );
}
