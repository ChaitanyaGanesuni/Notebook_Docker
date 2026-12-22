"use client";
import { Activity, BookOpen, ChartCandlestick, ChevronsLeft, ChevronsRight, CirclePlay, House, Moon, Settings, Sun, Wallet } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MARKETS, MARKET_IDS } from "@/lib/markets";
import { useMarket } from "@/lib/store/market";
import { usePrefs, type Panel } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";

export const goBoard = () => useUi.getState().set({ panel: null, open: null });
export const goPanel = (panel: Panel) => {
  const ui = useUi.getState();
  ui.set({ panel: ui.panel === panel ? null : panel, sector: null });
};
const replay = () => {
  goBoard();
  useUi.setState((s) => ({ replay: s.replay + 1 }));
};

/** Three bars either side of a centre line. */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 22 22" aria-hidden>
      <rect x="10" y="1" width="1.6" height="20" rx=".8" fill="currentColor" />
      <rect x="12.6" y="3" width="8.4" height="4" rx="1" fill="var(--green)" />
      <rect x="12.6" y="9" width="5" height="4" rx="1" fill="var(--green)" />
      <rect x="2" y="15" width="7" height="4" rx="1" fill="var(--red)" />
    </svg>
  );
}

export function Rail() {
  const open = usePrefs((s) => s.railOpen);
  const theme = usePrefs((s) => s.theme);
  const setPrefs = usePrefs((s) => s.set);
  const panel = useUi((s) => s.panel);
  const feed = useMarket((s) => s.feed);
  const items = [
    { id: "overview", label: "Overview", Icon: House, on: panel === "overview", run: () => goPanel("overview") },
    { id: "board", label: "Board", Icon: ChartCandlestick, on: panel === null, run: goBoard },
    { id: "watchlist", label: "Watchlist", Icon: BookOpen, on: panel === "watchlist", run: () => goPanel("watchlist") },
    { id: "replay", label: "Replay opening", Icon: CirclePlay, on: false, run: replay },
    { id: "signals", label: "Signals", Icon: Activity, on: panel === "signals", run: () => goPanel("signals") },
    { id: "paper", label: "Paper trading", Icon: Wallet, on: panel === "paper", run: () => goPanel("paper") },
    { id: "settings", label: "Settings", Icon: Settings, on: panel === "settings", run: () => goPanel("settings") },
  ];
  const tone = feed.loading ? "bg-faint" : feed.mode === "UNAVAILABLE" || feed.stale ? "bg-down" : feed.mode === "LIVE" ? "bg-up" : "bg-amber";
  const Chev = open ? ChevronsLeft : ChevronsRight;
  return (
    <nav aria-label="Main" className={`relative z-50 hidden h-dvh flex-none flex-col border-r border-line bg-rail md:flex ${open ? "w-[186px]" : "w-[68px]"}`}>
      <div className={`flex h-[52px] items-center ${open ? "gap-3 pl-[23px]" : "justify-center"}`}>
        <Logo />
        {open && <span className="tk text-[17px] whitespace-nowrap">Order Flow</span>}
      </div>
      <button type="button" className={`mb-3 flex h-8 items-center text-muted hover:text-ink ${open ? "gap-3 pl-[26px]" : "justify-center"}`} onClick={() => setPrefs({ railOpen: !open })} aria-expanded={open} aria-label={open ? "Collapse menu" : "Expand menu"}>
        <Chev size={17} />
        {open && <span className="text-[13px]">Collapse</span>}
      </button>
      <ul className="flex flex-col gap-[3px] px-[13px]">
        {items.map(({ id, label, Icon, on, run }) => (
          <li key={id}>
            <button type="button" onClick={run} aria-current={on ? "page" : undefined} aria-label={label} title={open ? undefined : label} className={`flex h-[34px] w-full items-center rounded-[9px] transition-colors ${open ? "gap-3 px-3" : "justify-center"} ${on ? "bg-[color-mix(in_srgb,var(--blue)_24%,var(--raised))] text-up" : "text-muted hover:bg-raised hover:text-ink"}`}>
              <Icon size={18} strokeWidth={1.9} />
              {open && <span className={`text-[13px] whitespace-nowrap ${on ? "text-ink" : ""}`}>{label}</span>}
            </button>
          </li>
        ))}
      </ul>
      <div className={`mt-auto flex flex-col gap-3 pb-4 ${open ? "items-start pl-[18px]" : "items-center"}`}>
        <button type="button" onClick={() => useUi.getState().set({ panel: "settings" })} className="flex items-center gap-3" aria-label={`Data source: ${feed.loading ? "connecting" : feed.mode.toLowerCase()}. Open settings.`} title={feed.reason}>
          <span className="flex size-[30px] items-center justify-center rounded-full border border-line-strong">
            <i className={`size-2 rounded-full ${tone}`} />
          </span>
          {open && <span className="text-[13px] text-muted">{feed.loading ? "Connecting" : feed.stale ? "Stale" : title(feed.mode)}</span>}
        </button>
        <button type="button" role="switch" aria-checked={theme === "light"} aria-label="Light theme" onClick={() => setPrefs({ theme: theme === "dark" ? "light" : "dark" })} className="flex h-[58px] w-[30px] flex-col items-center justify-between rounded-full border border-line-strong p-[3px]">
          <span className={`flex size-[22px] items-center justify-center rounded-full ${theme === "light" ? "bg-hover text-amber" : "text-faint"}`}><Sun size={13} /></span>
          <span className={`flex size-[22px] items-center justify-center rounded-full ${theme === "dark" ? "bg-hover text-amber" : "text-faint"}`}><Moon size={13} /></span>
        </button>
        <MarketMenu wide={open} />
      </div>
    </nav>
  );
}

const title = (s: string) => s[0] + s.slice(1).toLowerCase();

function MarketMenu({ wide }: { wide: boolean }) {
  const [show, setShow] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const market = usePrefs((s) => s.market);
  useEffect(() => {
    if (!show) return;
    const off = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setShow(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setShow(false);
    window.addEventListener("pointerdown", off);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointerdown", off);
      window.removeEventListener("keydown", key);
    };
  }, [show]);
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setShow(!show)} aria-expanded={show} aria-label={`Market: ${MARKETS[market].label}. Change market.`} className="flex items-center gap-3">
        <span className="tk flex size-[32px] items-center justify-center rounded-full bg-[#3546d6] text-[11px] text-white">{MARKETS[market].label.slice(0, 3)}</span>
        {wide && <span className="text-[13px] text-muted">Change market</span>}
      </button>
      {show && (
        <ul className="anim-pop absolute bottom-0 left-[46px] z-50 w-44 rounded-lg border border-line-strong bg-panel p-1 shadow-2xl">
          {MARKET_IDS.map((m) => (
            <li key={m}>
              <button type="button" aria-current={m === market} className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-[13px] ${m === market ? "bg-raised text-ink" : "text-muted hover:bg-raised hover:text-ink"}`} onClick={() => { usePrefs.getState().set({ market: m }); useUi.getState().set({ open: null, hover: null }); setShow(false); }}>
                {MARKETS[m].label}
                <span className="text-[12px] text-faint">{MARKETS[m].noun}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Phone navigation. */
export function BottomNav() {
  const panel = useUi((s) => s.panel);
  const items = [
    { label: "Board", Icon: ChartCandlestick, on: panel === null, run: goBoard },
    { label: "Overview", Icon: House, on: panel === "overview", run: () => goPanel("overview") },
    { label: "Watchlist", Icon: BookOpen, on: panel === "watchlist", run: () => goPanel("watchlist") },
    { label: "Signals", Icon: Activity, on: panel === "signals", run: () => goPanel("signals") },
    { label: "Paper", Icon: Wallet, on: panel === "paper", run: () => goPanel("paper") },
    { label: "Settings", Icon: Settings, on: panel === "settings", run: () => goPanel("settings") },
  ];
  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-50 grid grid-cols-6 border-t border-line bg-rail pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map(({ label, Icon, on, run }) => (
        <button type="button" key={label} onClick={run} aria-current={on ? "page" : undefined} className={`flex h-[54px] flex-col items-center justify-center gap-1 text-[10.5px] ${on ? "text-up" : "text-muted"}`}>
          <Icon size={19} strokeWidth={1.9} />
          {label}
        </button>
      ))}
    </nav>
  );
}
