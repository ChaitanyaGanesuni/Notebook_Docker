"use client";
import { storageBlocked } from "@/lib/store/storage";
import { MARKETS } from "@/lib/markets";
import { GATEWAY_OFF } from "@/lib/feed/gateway";
import { startMarket, useMarket } from "@/lib/store/market";
import { usePrefs, type LayoutId, type Theme, type Widgets } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";
import { DataBadge } from "../shell/Header";
import { Section, Segmented, Toggle } from "./ui";

const LAYOUTS: { id: LayoutId; label: string; hint: string }[] = [
  { id: "full", label: "Full board", hint: "Flow chart, ranked cards and top picks" },
  { id: "cards", label: "Cards", hint: "Ranked cards and top picks, no flow chart" },
  { id: "flow", label: "Flow", hint: "Wide flow chart with the top picks" },
];
const WIDGETS: { id: keyof Widgets; label: string }[] = [
  { id: "indexTape", label: "Index tape in the header" },
  { id: "strip", label: "Distribution strip" },
  { id: "sectors", label: "Sector list" },
  { id: "heroCharts", label: "Charts on the top picks" },
  { id: "particles", label: "Moving particles" },
];

export function SettingsPanel() {
  const p = usePrefs();
  const feed = useMarket((s) => s.feed);
  return (
    <>
      <Section title="Data source">
        <div className="flex items-center gap-3">
          <DataBadge />
          <span className="text-[13px] text-muted">{MARKETS[p.market].label}{feed.provider ? ` from ${feed.provider}` : ""}</span>
        </div>
        <p className="mt-2 text-[12.5px] leading-relaxed text-muted">{explain(feed.mode, feed.reason)}</p>
        <div className="mt-2"><Toggle on={p.allowSim} onChange={() => p.set({ allowSim: !p.allowSim })} label="Use a simulated session when no feed is available" hint="Off means the board stays empty instead of showing generated prices." /></div>
        {!GATEWAY_OFF && <button type="button" onClick={() => void startMarket(p.market)} className="mt-1 h-8 rounded-lg border border-line-strong px-3 text-[12.5px] font-semibold hover:bg-raised">Check the feed again</button>}
      </Section>
      <Section title="Theme">
        <Segmented<Theme> label="Theme" value={p.theme} onChange={(theme) => p.set({ theme })} options={[{ id: "dark", label: "Dark" }, { id: "light", label: "Light" }]} />
      </Section>
      <Section title="Layout">
        <div role="radiogroup" aria-label="Layout" className="grid gap-1.5">
          {LAYOUTS.map((l) => (
            <button key={l.id} type="button" role="radio" aria-checked={p.layout === l.id} onClick={() => p.set({ layout: l.id })} className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left ${p.layout === l.id ? "border-up bg-raised" : "border-line hover:bg-raised"}`}>
              <Thumb id={l.id} />
              <span><span className="block text-[13px] font-semibold">{l.label}</span><span className="block text-[12px] text-faint">{l.hint}</span></span>
            </button>
          ))}
        </div>
      </Section>
      <Section title="Visible widgets">
        {WIDGETS.map((w) => <Toggle key={w.id} on={p.widgets[w.id]} onChange={() => p.toggleWidget(w.id)} label={w.label} />)}
      </Section>
      <Section title="Saved in this browser">
        {storageBlocked() && <p className="mb-2 text-[12.5px] text-amber">This browser is blocking storage, so changes last only until you close or reload the page.</p>}
        <p className="text-[12.5px] leading-relaxed text-muted">Market, timeframe, theme, layout, widgets, watchlist and paper trades. Broker keys and tokens are never stored here. They belong in the gateway’s server environment.</p>
        <button type="button" onClick={() => { p.reset(); useUi.getState().notify("Settings and watchlist restored to defaults", "ok"); }} className="mt-3 h-8 rounded-lg border border-line-strong px-3 text-[12.5px] font-semibold hover:bg-raised">Restore defaults</button>
        <span className="ml-3 text-[12px] text-faint">Also clears the watchlist</span>
      </Section>
    </>
  );
}

function explain(mode: string, reason: string): string {
  if (mode === "SIMULATED") return `${reason}, so this session is generated on your device. None of these prices are real.`;
  if (mode === "LIVE") return `${reason}. Prices stream as they trade.`;
  if (mode === "DELAYED") return `${reason}. Prices arrive late, so do not time trades with them.`;
  return `${reason}.`;
}

function Thumb({ id }: { id: LayoutId }) {
  const bars = { full: [18, 6, 6, 10], cards: [0, 12, 14, 14], flow: [26, 0, 5, 9] }[id];
  return (
    <span className="flex h-7 w-11 flex-none gap-0.5 rounded bg-hover p-1" aria-hidden>
      {bars.map((w, i) => w > 0 && <i key={i} className={`h-full rounded-[1px] ${i === 0 ? "bg-blue/60" : i === 3 ? "bg-up/70" : "bg-muted/60"}`} style={{ flexGrow: w }} />)}
    </span>
  );
}
