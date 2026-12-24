import { useState } from "react";
import { cx } from "./controls";

export interface Datum {
  key: string;
  label: string;
  value: number;
}

/** One series over time as columns, with a tooltip on each and the same data as a table. */
export function ColumnChart({ title, unit, data }: { title: string; unit: string; data: Datum[] }) {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const max = Math.max(...data.map((d) => d.value), 1);
  const peak = data.findIndex((d) => d.value === max);
  const shown = active !== null ? data[active] : null;
  return (
    <figure className="m-0">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <figcaption className="font-serif text-lg font-semibold">{title}</figcaption>
        <button type="button" className="text-sm font-semibold text-soft underline-offset-4 hover:text-ink hover:underline" onClick={() => setTable(!table)}>
          {table ? "Show chart" : "Show table"}
        </button>
      </div>
      {table ? (
        <table className="w-full text-sm tabular-nums">
          <thead>
            <tr className="border-b border-rule text-left text-soft">
              <th className="py-1 font-semibold">Period</th>
              <th className="py-1 text-right font-semibold">{unit}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.key} className="border-b border-rule/60">
                <td className="py-1">{d.label}</td>
                <td className="py-1 text-right">{d.value.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div>
          <div className="flex h-40 items-end gap-0.5 border-b border-control" onMouseLeave={() => setActive(null)}>
            {data.map((d, i) => (
              <button
                key={d.key}
                type="button"
                aria-label={`${d.label}: ${d.value.toLocaleString()} ${unit.toLowerCase()}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="group relative flex h-full flex-1 items-end justify-center focus-visible:outline-offset-0"
              >
                {i === (active ?? peak) && d.value > 0 && (
                  <span className="absolute text-xs font-semibold whitespace-nowrap tabular-nums" style={{ bottom: `calc(${(d.value / max) * 86}% + 4px)` }}>
                    {d.value.toLocaleString()}
                  </span>
                )}
                <span
                  className={cx("w-full max-w-6 rounded-t-[4px] bg-bar transition-opacity", active !== null && active !== i && "opacity-45")}
                  style={{ height: d.value ? `max(3px, ${(d.value / max) * 86}%)` : 0 }}
                />
              </button>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-xs text-soft tabular-nums">
            <span>{data[0]?.label}</span>
            <span className="font-semibold text-ink" aria-live="polite">
              {shown ? `${shown.label}: ${shown.value.toLocaleString()} ${unit.toLowerCase()}` : ""}
            </span>
            <span>{data[data.length - 1]?.label}</span>
          </div>
        </div>
      )}
    </figure>
  );
}

/** Ranked categories as horizontal bars. Every bar is labelled, so no legend or tooltip is needed. */
export function RankedBars({ title, data }: { title: string; data: Datum[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <figure className="m-0">
      <figcaption className="mb-3 font-serif text-lg font-semibold">{title}</figcaption>
      <ul className="grid gap-2.5">
        {data.map((d) => (
          <li key={d.key} className="grid grid-cols-[8.5rem_1fr] items-center gap-3 text-sm">
            <span className="truncate">{d.label}</span>
            <span className="flex items-center gap-2">
              <span className="h-3 rounded-r-[4px] bg-bar" style={{ width: `max(3px, ${(d.value / max) * 82}%)` }} />
              <span className="tabular-nums text-soft">{d.value.toLocaleString()}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
