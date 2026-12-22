"use client";
import { Plus, Search, X } from "lucide-react";
import { useState } from "react";
import { MARKETS, findInstrument } from "@/lib/markets";
import { compact, money, pct } from "@/lib/format";
import { useMarket } from "@/lib/store/market";
import { usePrefs } from "@/lib/store/prefs";
import { openInstrument, searchInstruments } from "../shell/CommandSearch";
import { Spark } from "../board/HoverCard";
import { Empty, tone } from "./ui";

export function WatchlistPanel() {
  const ids = usePrefs((s) => s.watchlist);
  const market = usePrefs((s) => s.market);
  const board = useMarket((s) => s.board);
  const [q, setQ] = useState("");
  const hits = q.trim() ? searchInstruments(q, market, 30).filter((i) => !ids.includes(i.id)).slice(0, 8) : [];
  const { toggleWatch, set } = usePrefs.getState();
  const open = (id: string) => {
    const i = findInstrument(id);
    if (i) openInstrument(i);
  };
  const picks = board ? [...board.bulls.slice(0, 3), ...board.bears.slice(0, 3)] : [];
  return (
    <>
      <div className="border-b border-line p-3">
        <label className="flex h-9 items-center gap-2 rounded-lg border border-line-strong px-3">
          <Search size={14} className="text-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { toggleWatch(hits[0].id); setQ(""); } }} placeholder="Add a symbol" aria-label="Find an instrument to add" className="w-full bg-transparent text-[13px] outline-none placeholder:text-faint" />
          {q && <button type="button" aria-label="Clear" onClick={() => setQ("")} className="text-faint hover:text-ink"><X size={14} /></button>}
        </label>
        {q.trim() && (
          <ul className="mt-2">
            {hits.map((i) => (
              <li key={i.id}>
                <button type="button" onClick={() => { toggleWatch(i.id); setQ(""); }} className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-raised">
                  <Plus size={14} className="text-up" />
                  <span className="tk text-[14.5px]">{i.symbol}</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{i.name}</span>
                  <span className="text-[11px] text-faint">{MARKETS[i.market].label}</span>
                </button>
              </li>
            ))}
            {!hits.length && <li className="px-2 py-3 text-[13px] text-muted">Nothing to add for “{q}”.</li>}
          </ul>
        )}
      </div>
      {!ids.length ? (
        <Empty title="Your watchlist is empty">
          <p>Search above, or press the star on any instrument. The list is saved in this browser.</p>
          {picks.length > 0 && (
            <button type="button" onClick={() => set({ watchlist: picks.map((s) => s.id) })} className="mt-4 h-9 rounded-lg bg-hover px-4 text-[13px] font-semibold text-ink">
              Add the current top {picks.length}
            </button>
          )}
        </Empty>
      ) : (
        <ul className="p-2">
          {ids.map((id) => {
            const inst = findInstrument(id);
            if (!inst) return null;
            const s = board?.byId.get(id);
            return (
              <li key={id} className="group flex items-center rounded-lg hover:bg-raised">
                <button type="button" onClick={() => open(id)} className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2 text-left">
                  <span className="min-w-0 flex-1">
                    <span className="tk block truncate text-[15px] leading-tight">{inst.symbol}</span>
                    <span className="block truncate text-[11.5px] text-faint">{MARKETS[inst.market].label} · {inst.name}</span>
                  </span>
                  {s ? (
                    <>
                      <Spark sig={s} w={62} h={22} />
                      <span className="num w-[96px] text-right text-[12.5px]">
                        <span className="block">{money(s.ltp, inst)}</span>
                        <span className={`block text-[11.5px] ${tone(s.pct)}`}>{pct(s.pct)}</span>
                      </span>
                      <span className="num hidden w-[54px] text-right text-[11.5px] text-faint sm:block">{s.volume ? compact(s.volume, inst.currency) : ""}</span>
                    </>
                  ) : (
                    <span className="text-[12px] text-faint">{inst.market === market ? "No price" : `Open in ${MARKETS[inst.market].label}`}</span>
                  )}
                </button>
                <button type="button" onClick={() => toggleWatch(id)} aria-label={`Remove ${inst.symbol} from watchlist`} className="p-2.5 text-faint hover:text-down"><X size={14} /></button>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
