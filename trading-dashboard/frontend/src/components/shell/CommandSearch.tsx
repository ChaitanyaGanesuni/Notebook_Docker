"use client";
import { Search, Star } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ALL_INSTRUMENTS, MARKETS } from "@/lib/markets";
import { money, pct } from "@/lib/format";
import type { Instrument, MarketId } from "@/lib/types";
import { useMarket } from "@/lib/store/market";
import { usePrefs } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";

/** Rank matches: this market first, then symbol prefix, symbol, name. */
export function searchInstruments(q: string, market: MarketId, limit = 40): Instrument[] {
  const s = q.trim().toLowerCase();
  if (!s) return ALL_INSTRUMENTS.filter((i) => i.market === market).slice(0, limit);
  const scored: [number, Instrument][] = [];
  for (const i of ALL_INSTRUMENTS) {
    const sym = i.symbol.toLowerCase();
    const name = i.name.toLowerCase();
    const hit = sym === s ? 0 : sym.startsWith(s) ? 1 : name.startsWith(s) ? 2 : sym.includes(s) ? 3 : name.includes(s) ? 4 : i.sector.toLowerCase().includes(s) ? 5 : -1;
    if (hit >= 0) scored.push([hit + (i.market === market ? 0 : 2.5), i]);
  }
  return scored.sort((a, b) => a[0] - b[0]).slice(0, limit).map((x) => x[1]);
}

/** Open an instrument, switching market first when it trades elsewhere. */
export function openInstrument(i: Instrument) {
  if (usePrefs.getState().market !== i.market) usePrefs.getState().set({ market: i.market });
  useUi.getState().set({ open: i.id, search: false, hover: null });
}

export function CommandSearch() {
  const show = useUi((s) => s.search);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        useUi.setState((s) => ({ search: !s.search }));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return show ? <Dialog /> : null;
}

function Dialog() {
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const market = usePrefs((s) => s.market);
  const watch = usePrefs((s) => s.watchlist);
  const board = useMarket((s) => s.board);
  const list = useRef<HTMLUListElement>(null);
  const hits = useMemo(() => searchInstruments(q, market), [q, market]);
  const close = () => useUi.getState().set({ search: false });
  const move = (d: number) => {
    const n = Math.max(0, Math.min(hits.length - 1, at + d));
    setAt(n);
    list.current?.children[n]?.scrollIntoView({ block: "nearest" });
  };
  return (
    <div className="fixed inset-0 z-[80] flex justify-center bg-black/55 px-3 pt-[8vh]" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div role="dialog" aria-modal="true" aria-label="Search instruments" className="anim-pop flex h-fit max-h-[70vh] w-full max-w-[560px] flex-col overflow-hidden rounded-xl border border-line-strong bg-panel shadow-2xl">
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search size={16} className="text-faint" />
          <input
            autoFocus
            value={q}
            onChange={(e) => { setQ(e.target.value); setAt(0); }}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
              else if (e.key === "ArrowDown") { e.preventDefault(); move(1); }
              else if (e.key === "ArrowUp") { e.preventDefault(); move(-1); }
              else if (e.key === "Enter" && hits[at]) openInstrument(hits[at]);
            }}
            placeholder="Symbol, company or sector"
            aria-label="Search by symbol, company or sector"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-hits"
            aria-activedescendant={hits[at] ? `hit-${at}` : undefined}
            className="h-12 w-full bg-transparent text-[15px] outline-none placeholder:text-faint"
          />
        </div>
        <ul id="search-hits" role="listbox" ref={list} className="overflow-y-auto p-1.5">
          {hits.map((i, n) => {
            const s = board?.byId.get(i.id);
            const starred = watch.includes(i.id);
            return (
              <li key={i.id} id={`hit-${n}`} role="option" aria-selected={n === at} onPointerMove={() => n !== at && setAt(n)} className={`flex items-center rounded-lg ${n === at ? "bg-raised" : ""}`}>
                <button type="button" tabIndex={-1} className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2 text-left" onClick={() => openInstrument(i)}>
                  <span className="w-[52px] flex-none text-[10.5px] font-semibold text-faint">{MARKETS[i.market].label}</span>
                  <span className="min-w-0 flex-1">
                    <span className="tk block truncate text-[15px] leading-tight">{i.symbol}</span>
                    <span className="block truncate text-[12px] text-muted">{i.name}</span>
                  </span>
                  {s && (
                    <span className="num text-right text-[12px]">
                      <span className="block">{money(s.ltp, i)}</span>
                      <span className={`block ${s.pct >= 0 ? "text-up" : "text-down"}`}>{pct(s.pct)}</span>
                    </span>
                  )}
                </button>
                <button type="button" tabIndex={-1} aria-label={`${starred ? "Remove" : "Add"} ${i.symbol} ${starred ? "from" : "to"} watchlist`} className={`p-3 ${starred ? "text-amber" : "text-faint hover:text-ink"}`} onClick={() => usePrefs.getState().toggleWatch(i.id)}>
                  <Star size={15} fill={starred ? "currentColor" : "none"} />
                </button>
              </li>
            );
          })}
          {!hits.length && <li className="px-4 py-8 text-center text-[13px] text-muted">No instrument matches “{q}”.</li>}
        </ul>
      </div>
    </div>
  );
}
