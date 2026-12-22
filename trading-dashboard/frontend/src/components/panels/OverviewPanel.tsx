"use client";
import { useMemo } from "react";
import { useNow } from "@/lib/useNow";
import { INDICES, MARKETS, MARKET_IDS, hhmm, isMarketOpen } from "@/lib/markets";
import { compact, money, pct, price, signed } from "@/lib/format";
import type { Signal } from "@/lib/types";
import { useMarket } from "@/lib/store/market";
import { usePrefs } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";
import { Empty, Section, tone } from "./ui";

export function OverviewPanel() {
  const board = useMarket((s) => s.board);
  const indices = useMarket((s) => s.indices);
  const market = usePrefs((s) => s.market);
  const now = useNow();
  const lists = useMemo(() => {
    if (!board) return null;
    const by = [...board.signals].sort((a, b) => b.pct - a.pct);
    const active = [...board.signals].filter((s) => s.volume > 0).sort((a, b) => b.volume * b.ltp - a.volume * a.ltp);
    return { up: by.slice(0, 5), down: by.slice(-5).reverse(), active: active.slice(0, 5), adv: by.filter((s) => s.pct > 0).length, dec: by.filter((s) => s.pct < 0).length };
  }, [board]);
  return (
    <>
      <Section title="Markets" aside="Regular hours, holidays not checked">
        <ul>
          {MARKET_IDS.map((m) => {
            const def = MARKETS[m];
            const open = isMarketOpen(def, now);
            return (
              <li key={m}>
                <button type="button" aria-current={m === market} onClick={() => usePrefs.getState().set({ market: m })} className={`flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-[13px] ${m === market ? "bg-raised" : "hover:bg-raised"}`}>
                  <i className={`size-2 rounded-full ${open ? "bg-up" : "bg-faint"}`} aria-hidden />
                  <span className="w-16 text-left font-semibold">{def.label}</span>
                  <span className="text-muted">{open ? "Open" : "Closed"}</span>
                  <span className="num ml-auto text-[12px] text-muted">{hhmm(now / 1000, def.tz)}</span>
                  <span className="w-[104px] truncate text-right text-[12px] text-faint">{def.tz.split("/").pop()?.replace("_", " ")}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Section>
      {(["INDIA", "GLOBAL"] as const).map((region) => (
        <Section key={region} title={region === "INDIA" ? "Indian indices" : "Global indices"} aside={indices.length ? undefined : "Not available from this source"}>
          <table className="w-full text-[13px]">
            <tbody>
              {INDICES.filter((d) => d.region === region).map((d) => {
                const q = indices.find((x) => x.id === d.id);
                const p = q ? (q.ltp / q.prevClose - 1) * 100 : 0;
                return (
                  <tr key={d.id} className="h-7">
                    <th scope="row" className="text-left font-medium text-muted">{d.label}</th>
                    <td className="num text-right">{q ? price(q.ltp, { currency: region === "INDIA" ? "INR" : "USD", decimals: 2 }) : "–"}</td>
                    <td className={`num w-[84px] text-right ${q ? tone(p) : ""}`}>{q ? signed(q.ltp - q.prevClose) : ""}</td>
                    <td className={`num w-[72px] text-right ${q ? tone(p) : ""}`}>{q ? pct(p) : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>
      ))}
      {lists ? (
        <>
          <Section title={`${MARKETS[market].label} breadth`} aside={`${lists.adv} up, ${lists.dec} down`}>
            <div className="flex h-2 gap-0.5 overflow-hidden rounded-sm" aria-hidden>
              <i className="bg-up" style={{ flexGrow: lists.adv }} />
              <i className="bg-down" style={{ flexGrow: lists.dec }} />
            </div>
            <p className="mt-2 text-[12.5px] text-muted">
              Signals lean <b className="text-up">{board!.bulls.length} bullish</b> and <b className="text-down">{board!.bears.length} bearish</b>.
            </p>
          </Section>
          <Section title="Sectors" aside="Average change">
            <ul className="grid grid-cols-2 gap-x-4">
              {board!.sectors.map((x) => (
                <li key={x.name}>
                  <button type="button" onClick={() => useUi.getState().set({ panel: "signals", sector: x.name })} className="-mx-1.5 flex w-[calc(100%+12px)] items-baseline justify-between gap-2 rounded px-1.5 py-1 text-[12.5px] hover:bg-raised">
                    <span className="truncate text-muted">{x.name} <span className="text-faint">{x.adv}/{x.total}</span></span>
                    <span className={`num ${tone(x.pct)}`}>{pct(x.pct)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </Section>
          <Section title="Top gainers"><Movers list={lists.up} /></Section>
          <Section title="Top losers"><Movers list={lists.down} /></Section>
          {lists.active.length > 0 && <Section title="Most traded" aside="By value"><Movers list={lists.active} value /></Section>}
        </>
      ) : (
        <Empty title="No prices loaded">Breadth and movers appear when this market has data.</Empty>
      )}
    </>
  );
}

function Movers({ list, value }: { list: Signal[]; value?: boolean }) {
  return (
    <ul>
      {list.map((s) => (
        <li key={s.id}>
          <button type="button" onClick={() => useUi.getState().set({ open: s.id, panel: null })} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-md px-2 py-1.5 text-[13px] hover:bg-raised">
            <span className="min-w-0 flex-1 text-left">
              <span className="tk block truncate text-[14.5px] leading-tight">{s.inst.symbol}</span>
              <span className="block truncate text-[11.5px] text-faint">{s.inst.name}</span>
            </span>
            <span className="num text-[12px] text-faint">{value ? compact(s.volume * s.ltp, s.inst.currency) : s.volume ? compact(s.volume, s.inst.currency) : ""}</span>
            <span className="num w-[92px] text-right">{money(s.ltp, s.inst)}</span>
            <span className={`num w-[68px] text-right ${tone(s.pct)}`}>{pct(s.pct)}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}
