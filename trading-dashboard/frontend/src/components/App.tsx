"use client";
import dynamic from "next/dynamic";
import { RefreshCw, TriangleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Board } from "./board/Board";
import { CommandSearch } from "./shell/CommandSearch";
import { Header } from "./shell/Header";
import { BottomNav, Rail } from "./shell/Rail";
import { MARKETS } from "@/lib/markets";
import { startMarket, useMarket } from "@/lib/store/market";
import { startPaperEngine, usePaper } from "@/lib/store/paper";
import { usePrefs } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";

const PanelHost = dynamic(() => import("./panels/PanelHost").then((m) => m.PanelHost), { ssr: false });
const Workspace = dynamic(() => import("./workspace/Workspace").then((m) => m.Workspace), { ssr: false });

export function App() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    // Saved preferences live in localStorage, so they are read after mount.
    void Promise.all([usePrefs.persist.rehydrate(), usePaper.persist.rehydrate()]).then(() => setReady(true));
  }, []);
  return ready ? <Dashboard /> : <div className="h-dvh bg-bg" />;
}

function Dashboard() {
  const market = usePrefs((s) => s.market);
  const allowSim = usePrefs((s) => s.allowSim);
  const theme = usePrefs((s) => s.theme);
  const panel = useUi((s) => s.panel);
  const open = useUi((s) => s.open);

  useEffect(() => void startMarket(market), [market, allowSim]);
  useEffect(() => startPaperEngine(), []);
  useEffect(() => {
    if (theme === "light") document.documentElement.dataset.theme = "light";
    else delete document.documentElement.dataset.theme;
  }, [theme]);
  useEffect(() => {
    if (open) usePrefs.setState((s) => ({ selected: { ...s.selected, [open.split(":")[0]]: open } }));
  }, [open]);

  return (
    <div className="flex h-dvh overflow-hidden bg-bg">
      <Rail />
      <div className="flex min-w-0 flex-1 flex-col">
        <Header />
        <StaleBar />
        <main className="relative min-h-0 flex-1 max-md:pb-[calc(54px+env(safe-area-inset-bottom))]">
          <div className="h-full overflow-x-hidden overflow-y-auto">
            <Stage />
          </div>
          {open && <Workspace key={open} id={open} />}
          {panel && <PanelHost panel={panel} />}
        </main>
      </div>
      <BottomNav />
      <CommandSearch />
      <Toast />
    </div>
  );
}

function Stage() {
  const board = useMarket((s) => s.board);
  const feed = useMarket((s) => s.feed);
  const market = useMarket((s) => s.market);
  if (board?.signals.length) return <Board board={board} />;
  if (feed.loading || feed.mode !== "UNAVAILABLE") return <Skeleton note={feed.loading ? "Connecting" : feed.reason} />;
  return (
    <div className="flex h-full min-h-[420px] items-center justify-center p-6">
      <div className="max-w-[420px] text-center">
        <TriangleAlert className="mx-auto text-amber" size={26} />
        <h1 className="mt-4 text-[17px] font-semibold">{MARKETS[market].label} data is unavailable</h1>
        <p className="mt-2 text-[13.5px] leading-relaxed text-muted">{feed.reason}. No prices are shown until a data source answers.</p>
        <div className="mt-5 flex justify-center gap-2">
          <button type="button" className="flex h-9 items-center gap-2 rounded-lg border border-line-strong px-4 text-[13px] font-semibold hover:bg-raised" onClick={() => void startMarket(market)}>
            <RefreshCw size={14} /> Try again
          </button>
          {!usePrefs.getState().allowSim && (
            <button type="button" className="h-9 rounded-lg bg-hover px-4 text-[13px] font-semibold hover:bg-raised" onClick={() => usePrefs.getState().set({ allowSim: true })}>
              Show simulated session
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Skeleton({ note = "Loading market data" }: { note?: string }) {
  return (
    <div className="relative grid h-full min-h-[420px] gap-4 p-6 *:animate-pulse md:grid-cols-[1.6fr_1fr]" role="status">
      <p className="absolute inset-x-0 top-1/2 z-10 animate-none! px-6 text-center text-[13px] text-muted">{note}</p>
      <div className="rounded-lg bg-raised" />
      <div className="hidden grid-rows-3 gap-4 md:grid">
        <div className="rounded-lg bg-raised" />
        <div className="rounded-lg bg-raised" />
        <div className="rounded-lg bg-raised" />
      </div>
    </div>
  );
}

function StaleBar() {
  const lost = useMarket((s) => s.board !== null && s.feed.mode === "UNAVAILABLE");
  const stale = useMarket((s) => s.feed.stale) || lost;
  const reason = useMarket((s) => s.feed.reason);
  if (!stale) return null;
  return (
    <div role="alert" className="flex flex-none items-center gap-2 border-b border-line bg-[color-mix(in_srgb,var(--red)_16%,var(--bg))] px-4 py-1.5 text-[12.5px]">
      <TriangleAlert size={14} className="flex-none text-down" />
      <span className="min-w-0 truncate">Prices have stopped updating, so what you see may be old. Paper orders are paused while the feed reconnects.</span>
      <span className="ml-auto hidden text-muted lg:block">{reason}</span>
    </div>
  );
}

function Toast() {
  const toast = useUi((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useUi.setState((s) => (s.toast?.id === toast.id ? { toast: null } : s)), 4200);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  const tone = toast.tone === "ok" ? "text-up" : toast.tone === "bad" ? "text-down" : "text-blue";
  return (
    <div role="status" key={toast.id} className="anim-sheet fixed bottom-[76px] left-1/2 z-[90] flex max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-lg border border-line-strong bg-panel py-2.5 pr-2 pl-4 text-[13px] shadow-2xl md:bottom-6">
      <i className={`size-2 flex-none rounded-full bg-current ${tone}`} aria-hidden />
      {toast.text}
      <button type="button" aria-label="Dismiss" className="rounded p-1.5 text-faint hover:text-ink" onClick={() => useUi.getState().set({ toast: null })}><X size={14} /></button>
    </div>
  );
}
