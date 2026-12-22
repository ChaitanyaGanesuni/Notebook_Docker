"use client";
import { memo } from "react";
import type { SectorStat } from "@/lib/types";
import { pct } from "@/lib/format";
import { useUi } from "@/lib/store/ui";
import type { Geo } from "./geometry";

/** Advancing sectors hang from the top, declining ones stack down from the zero line. */
export const SectorRail = memo(function SectorRail({ sectors, geo, intro }: { sectors: SectorStat[]; geo: Geo; intro: boolean }) {
  const up = sectors.filter((s) => s.pct >= 0);
  const dn = sectors.filter((s) => s.pct < 0);
  const k = geo.k;
  const rowUp = Math.min(19 * k, (geo.zeroY - geo.top - 60 * k) / Math.max(1, up.length));
  const rowDn = Math.min(19 * k, (geo.bottom - geo.zeroY + 2) / Math.max(1, dn.length));
  const row = (s: SectorStat, y: number, h: number, i: number) => {
    const max = Math.min(s.total, 16);
    const adv = Math.round((s.adv / s.total) * max);
    return (
      <button
        type="button"
        key={s.name}
        className={`sector ${s.pct >= 0 ? "is-up" : "is-dn"} ${intro ? "intro-fade" : ""}`}
        style={{ left: geo.sector.x, top: y, width: geo.sector.w, height: h - 1.5, animationDelay: intro ? `${420 + i * 28}ms` : undefined }}
        onPointerEnter={() => useUi.getState().set({ hoverSector: s.name })}
        onPointerLeave={() => useUi.getState().set({ hoverSector: null })}
        onClick={() => useUi.getState().set({ panel: "signals", sector: s.name, hoverSector: null })}
        title={`${s.name}: ${s.adv} of ${s.total} advancing. Click to list them.`}
      >
        <span className="flex w-full items-end justify-between" style={{ fontSize: Math.min(7.6 * k, h * 0.46), lineHeight: 1 }}>
          <span className="lbl truncate">{s.name}</span>
          <span className="num v">{pct(s.pct)}</span>
        </span>
        <span className="bar w-full" style={{ height: Math.max(3, h * 0.29) }}>
          {Array.from({ length: max }, (_, j) => (
            <i key={j} className={j < adv ? "a" : "d"} />
          ))}
        </span>
      </button>
    );
  };
  return (
    <div className="board-dim absolute inset-0 pointer-events-none [&>*]:pointer-events-auto">
      {up.map((s, i) => row(s, geo.top + 4 * k + i * rowUp, rowUp, i))}
      {dn.map((s, i) => row(s, geo.zeroY - 5 * k + i * rowDn, rowDn, up.length + i))}
    </div>
  );
});
