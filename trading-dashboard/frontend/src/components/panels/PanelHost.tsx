"use client";
import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Panel } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";
import { OverviewPanel } from "./OverviewPanel";
import { PaperPanel } from "./PaperPanel";
import { SettingsPanel } from "./SettingsPanel";
import { SignalsPanel } from "./SignalsPanel";
import { WatchlistPanel } from "./WatchlistPanel";

const PANELS = {
  overview: { title: "Overview", width: 440, View: OverviewPanel },
  watchlist: { title: "Watchlist", width: 440, View: WatchlistPanel },
  signals: { title: "Signals", width: 860, View: SignalsPanel },
  paper: { title: "Paper trading", width: 600, View: PaperPanel },
  settings: { title: "Settings", width: 440, View: SettingsPanel },
} as const;

/** Slides out next to the rail, over the board. Full screen on phones. */
export function PanelHost({ panel }: { panel: NonNullable<Panel> }) {
  const { title, width, View } = PANELS[panel];
  const ref = useRef<HTMLElement>(null);
  const close = () => useUi.getState().set({ panel: null, sector: null });
  useEffect(() => {
    ref.current?.focus();
  }, [panel]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !useUi.getState().search) useUi.getState().set({ panel: null, sector: null });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  return (
    <>
      <div className="absolute inset-0 z-[44] hidden bg-black/35 md:block" onPointerDown={close} aria-hidden />
      <aside ref={ref} tabIndex={-1} key={panel} aria-label={title} style={{ maxWidth: width }} className="anim-drawer absolute inset-y-0 left-0 z-[45] flex w-full flex-col border-r border-line-strong bg-panel shadow-2xl outline-none max-md:max-w-none! max-md:pb-[calc(54px+env(safe-area-inset-bottom))]">
        <header className="flex h-12 flex-none items-center justify-between border-b border-line pr-2 pl-4">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <button type="button" onClick={close} aria-label={`Close ${title.toLowerCase()}`} className="rounded-lg p-2 text-muted hover:bg-raised hover:text-ink"><X size={17} /></button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><View /></div>
      </aside>
    </>
  );
}
