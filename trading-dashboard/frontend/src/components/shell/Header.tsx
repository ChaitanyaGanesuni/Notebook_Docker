"use client";
import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { INDICES, MARKETS, MARKET_IDS, UNIVERSE, hhmm, isMarketOpen, marketClock } from "@/lib/markets";
import { pct, price } from "@/lib/format";
import { useMarket } from "@/lib/store/market";
import { usePrefs } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";

export function Header() {
  const market = usePrefs((s) => s.market);
  const tape = usePrefs((s) => s.widgets.indexTape);
  const def = MARKETS[market];
  const search = () => useUi.getState().set({ search: true });
  const mac = useMac();
  return (
    <header className="relative z-40 flex-none border-b border-line">
      <div className="flex h-10 items-center gap-3 pr-3 pl-3 md:pl-[30px]">
        <button type="button" onClick={search} className="flex h-8 w-full max-w-[275px] min-w-0 items-center gap-2 rounded-[7px] border border-line bg-panel px-3 text-[13px] text-muted hover:border-line-strong hover:text-ink md:w-[275px] md:flex-none" aria-keyshortcuts="Meta+K Control+K">
          <Search size={14} className="flex-none" />
          <span className="truncate">Search {UNIVERSE[market].length} {def.noun}</span>
          <kbd className="num ml-auto hidden rounded border border-line px-1.5 text-[10px] text-faint md:block">{mac ? "⌘K" : "Ctrl K"}</kbd>
        </button>
        {tape ? <Tape /> : <span className="hidden flex-1 lg:block" />}
        <div className="hidden xl:block"><MarketTabs /></div>
        <DataBadge />
        <Clock />
      </div>
      <div className="overflow-x-auto border-t border-line px-3 py-1.5 [scrollbar-width:none] xl:hidden"><MarketTabs /></div>
    </header>
  );
}

function useMac() {
  const [mac, setMac] = useState(true);
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.userAgent)), []);
  return mac;
}

export function MarketTabs() {
  const market = usePrefs((s) => s.market);
  return (
    <div role="group" aria-label="Market" className="flex items-center gap-0.5">
      {MARKET_IDS.map((m) => (
        <button type="button" key={m} aria-pressed={m === market} onClick={() => { usePrefs.getState().set({ market: m }); useUi.getState().set({ open: null, hover: null, sector: null }); }} className={`h-7 rounded-md px-2.5 text-[11.5px] font-semibold tracking-wide whitespace-nowrap ${m === market ? "bg-hover text-ink" : "text-faint hover:text-ink"}`}>
          {MARKETS[m].label}
        </button>
      ))}
    </div>
  );
}

function Tape() {
  const indices = useMarket((s) => s.indices);
  const market = usePrefs((s) => s.market);
  const home = market === "NSE" || market === "BSE" ? "INDIA" : "GLOBAL";
  const defs = INDICES.filter((d) => d.region === home).slice(0, 4);
  return (
    <button type="button" onClick={() => useUi.getState().set({ panel: "overview" })} className="hidden h-8 min-w-0 flex-1 flex-wrap gap-x-5 overflow-hidden px-2 lg:flex" aria-label="Open market overview">
      {defs.map((d) => {
        const q = indices.find((x) => x.id === d.id);
        if (!q) return null;
        const p = (q.ltp / q.prevClose - 1) * 100;
        return (
          <span key={d.id} className="flex h-8 items-center gap-1.5 text-[11px] whitespace-nowrap">
            <span className="font-semibold text-faint">{d.label}</span>
            <span className="num text-muted">{price(q.ltp, { currency: home === "INDIA" ? "INR" : "USD", decimals: 2 })}</span>
            <span className={`num ${p >= 0 ? "text-up" : "text-down"}`}>{pct(p)}</span>
          </span>
        );
      })}
    </button>
  );
}

/** Says where the numbers come from. Never hidden. */
export function DataBadge() {
  const feed = useMarket((s) => s.feed);
  const text = feed.loading ? "CONNECTING" : feed.stale ? "STALE" : feed.mode;
  const tone = feed.loading ? "text-faint" : feed.stale || feed.mode === "UNAVAILABLE" ? "text-down" : feed.mode === "LIVE" ? "text-up" : "text-amber";
  return (
    <button type="button" onClick={() => useUi.getState().set({ panel: "settings" })} title={`${feed.reason}. Click for data source settings.`} className={`flex h-6 flex-none items-center gap-1.5 rounded border border-current/40 px-2 text-[10.5px] font-bold tracking-wider ${tone}`}>
      <i className="size-1.5 rounded-full bg-current" aria-hidden />
      {text}
    </button>
  );
}

function Clock() {
  const market = usePrefs((s) => s.market);
  const def = MARKETS[market];
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(t);
  }, []);
  const open = isMarketOpen(def, now);
  const c = marketClock(def.tz, now);
  return (
    <span className="hidden flex-none items-center gap-2 text-[11px] whitespace-nowrap text-faint sm:flex" title={`${def.label} regular hours, ${def.tz}. Exchange holidays are not checked.`} suppressHydrationWarning>
      <span className={open ? "text-up" : ""}>{def.label} {open ? "open" : "closed"}</span>
      <span className="num text-muted">{hhmm(now / 1000, def.tz)}</span>
      <span className="sr-only">{c.date}</span>
    </span>
  );
}
