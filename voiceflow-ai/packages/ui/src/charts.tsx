import { motion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cx } from "./controls";

export interface Datum {
  key: string;
  label: string;
  value: number;
}

/** A smooth line through every point that never rises above or falls below its neighbours. */
function curve(p: [number, number][]): string {
  if (p.length < 2) return p.length ? `M${p[0]}` : "";
  const slope = p.slice(1).map((b, i) => (b[1] - p[i]![1]) / (b[0] - p[i]![0]));
  const at = p.map((_, i) => {
    const [a, b] = [slope[i - 1], slope[i]];
    if (a === undefined || b === undefined || a * b <= 0) return 0;
    return (2 * a * b) / (a + b);
  });
  return p.slice(1).reduce((d, b, i) => {
    const a = p[i]!;
    const w = (b[0] - a[0]) / 3;
    return `${d}C${a[0] + w},${a[1] + at[i]! * w} ${b[0] - w},${b[1] - at[i + 1]! * w} ${b[0]},${b[1]}`;
  }, `M${p[0]}`);
}

const TALL = 210;

/** One series over time, drawn as a hill. Each point can be read with the pointer or the arrow keys, and as a table. */
export function RidgeChart({ title, unit, data, action }: { title: string; unit: string; data: Datum[]; action?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(e!.contentRect.width));
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, [table]);

  const max = Math.max(...data.map((d) => d.value), 1);
  const peak = data.findIndex((d) => d.value === max);
  const x = (i: number) => (data.length > 1 ? (i / (data.length - 1)) * width : width / 2);
  const y = (v: number) => TALL - (v / max) * (TALL - 34);
  const points = data.map((d, i) => [x(i), y(d.value)] as [number, number]);
  const ridge = curve(points);
  const near = (e: React.PointerEvent<HTMLDivElement>) => {
    const at = (e.clientX - e.currentTarget.getBoundingClientRect().left) / Math.max(1, width);
    setActive(Math.min(data.length - 1, Math.max(0, Math.round(at * (data.length - 1)))));
  };
  const step = (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!by) return;
    e.preventDefault();
    setActive((i) => Math.min(data.length - 1, Math.max(0, (i ?? peak) + by)));
  };
  const key = data.map((d) => d.key).join();

  return (
    <figure className="m-0">
      {table ? (
        <div className="mt-6 max-h-60 overflow-y-auto rounded-2xl bg-raised px-5 py-2">
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-rule text-left text-soft">
                <th className="py-1.5 font-semibold">Period</th>
                <th className="py-1.5 text-right font-semibold">{unit}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.key} className="border-b border-rule/60">
                  <td className="py-1.5">{d.label}</td>
                  <td className="py-1.5 text-right">{d.value.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div ref={box} role="group" tabIndex={0} aria-label={`${title}. Use the left and right arrow keys to read each value.`} onPointerMove={near} onPointerLeave={() => setActive(null)} onKeyDown={step} onBlur={() => setActive(null)} className="relative rounded-lg" style={{ height: TALL }}>
            {width > 0 && (
              <motion.svg key={key} width={width} height={TALL} className="block overflow-visible" aria-hidden="true" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} style={{ originY: 1 }} transition={{ type: "spring", stiffness: 70, damping: 15 }}>
                <defs>
                  <linearGradient id="ridge-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="var(--bar)" />
                    <stop offset="1" stopColor="var(--bar)" stopOpacity="0.45" />
                  </linearGradient>
                  <clipPath id="ridge-clip">
                    <path d={`${ridge}L${width},${TALL}L0,${TALL}Z`} />
                  </clipPath>
                </defs>
                <path d={`${ridge}L${width},${TALL}L0,${TALL}Z`} fill="url(#ridge-fill)" />
                <g clipPath="url(#ridge-clip)" fill="none" stroke="var(--sheet)" strokeWidth="1.2">
                  {[9, 20, 33, 48].map((dy, i) => (
                    <path key={dy} d={ridge} transform={`translate(0 ${dy})`} opacity={0.42 - i * 0.09} />
                  ))}
                </g>
                <path d={ridge} fill="none" stroke="var(--bar)" strokeWidth="2" />
              </motion.svg>
            )}
            {width > 0 && active !== null && points[active] && (
              <motion.div className="pointer-events-none absolute top-0 left-0" initial={false} animate={{ x: points[active]![0], y: points[active]![1] }} transition={{ type: "spring", stiffness: 500, damping: 40 }}>
                <span className="absolute left-0 w-px bg-ink/50" style={{ height: TALL - points[active]![1] }} />
                <span className="absolute size-3 -translate-1/2 rounded-full bg-bar ring-2 ring-raised" />
                <span className={cx("absolute bottom-3 rounded-xl bg-ink px-3 py-1.5 text-sm font-semibold whitespace-nowrap text-sheet tabular-nums shadow-sheet", active < data.length * 0.12 ? "-left-3" : active > data.length * 0.88 ? "-right-3" : "-translate-x-1/2")}>
                  {data[active]!.value.toLocaleString()} <span className="font-normal opacity-80">{data[active]!.label}</span>
                </span>
              </motion.div>
            )}
          </div>
          <div className="flex justify-between border-t border-ink/60 pt-1.5 text-sm tabular-nums">
            <span>{data[0]?.label}</span>
            <span>{data[data.length - 1]?.label}</span>
          </div>
          <span className="sr-only" aria-live="polite">
            {active !== null && `${data[active]!.label}: ${data[active]!.value.toLocaleString()} ${unit.toLowerCase()}`}
          </span>
        </>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <figcaption className="font-semibold">{title}</figcaption>
        <div className="flex items-center gap-3">
          <button type="button" className="text-sm font-semibold underline-offset-4 hover:underline" onClick={() => setTable(!table)}>
            {table ? "Show chart" : "Show table"}
          </button>
          {action}
        </div>
      </div>
    </figure>
  );
}

/** Ranked categories as horizontal bars. Every bar is labelled, so no legend or tooltip is needed. */
export function RankedBars({ title, data }: { title: string; data: Datum[] }) {
  const max = Math.max(...data.map((d) => d.value), 1);
  return (
    <figure className="m-0">
      <figcaption className="mb-5 font-serif text-2xl font-medium tracking-[-0.012em]">{title}</figcaption>
      <ul className="grid gap-3">
        {data.map((d, i) => (
          <li key={d.key} className="grid grid-cols-[8.5rem_1fr] items-center gap-3" style={{ "--i": i } as React.CSSProperties}>
            <span className="truncate">{d.label}</span>
            <span className="flex items-center gap-2">
              <span className="fill-x h-4 rounded-r-[4px] bg-bar" style={{ width: `max(3px, ${(d.value / max) * 82}%)` }} />
              <span className="tabular-nums text-soft">{d.value.toLocaleString()}</span>
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}
