"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Board as BoardData, Signal } from "@/lib/types";
import { useMarket } from "@/lib/store/market";
import { usePrefs } from "@/lib/store/prefs";
import { useUi } from "@/lib/store/ui";
import { FlowCanvas, INTRO } from "./FlowCanvas";
import { HeroCard } from "./HeroCard";
import { HoverCard } from "./HoverCard";
import { PickCard } from "./PickCard";
import { SectorRail } from "./SectorRail";
import { makeModel } from "./drawFlow";
import { computeGeo, HERO_COUNT, type BoardMode, type Geo } from "./geometry";
import { PALETTES, type Palette } from "./palette";

/** The whole reference screen below the header, laid out from the size of its own box. */
export function Board({ board }: { board: BoardData }) {
  const root = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const clock = useMarket((s) => s.clock);
  const { theme, layout, widgets } = usePrefs();
  const pal = PALETTES[theme];
  const fontsReady = useFonts();
  const introAt = useIntro(board.market);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      const h = Math.round(e.contentRect.height);
      setBox((b) => (b && b.w === w && b.h === h ? b : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const mode: BoardMode = !box || box.w >= 960 ? "desktop" : box.w >= 660 ? "tablet" : "mobile";
  const flowH = !box ? 0 : mode === "desktop" ? box.h : mode === "tablet" ? Math.max(620, Math.min(860, window.innerHeight - 40)) : 430;
  const geo = useMemo(() => (box ? computeGeo(board, box.w, flowH, mode, layout) : null), [board, box, flowH, mode, layout]);
  const model = useMemo(() => (geo ? makeModel(board, geo, pal) : null), [board, geo, pal]);
  useHighlight(root, board);

  const intro = introAt !== null;
  const showFlow = mode !== "mobile" || layout !== "cards";
  return (
    <div ref={root} className={`board relative w-full ${mode === "desktop" ? "h-full overflow-hidden" : "min-h-full"}`}>
      {geo && model && (
        <>
          {showFlow && (
            <div className="relative" style={{ height: flowH }}>
              <FlowCanvas model={model} now={clock} introAt={introAt} strip={widgets.strip} particles={widgets.particles} fontsReady={fontsReady} />
              {widgets.sectors && geo.sector.w > 0 && geo.hasFlow && mode !== "mobile" && <SectorRail sectors={board.sectors} geo={geo} intro={intro} />}
              {geo.cards.map((c) => (
                <PickCard key={c.sig.id} sig={c.sig} x={c.x} y={c.y} w={c.w} h={c.h} col={c.col} k={geo.k} pal={pal} intro={intro} />
              ))}
              {geo.heroes.map((h) => (
                <HeroCard key={h.sig.id} sig={h.sig} w={h.w} h={h.h} k={geo.k} primary={h.primary} pal={pal} chart={widgets.heroCharts} delay={intro ? INTRO.heroes + h.sig.rank * 70 : null} style={{ left: h.x, top: h.y }} />
              ))}
              {mode !== "mobile" && <HoverLayer board={board} geo={geo} pal={pal} />}
            </div>
          )}
          {mode !== "desktop" && box && <Stacked board={board} width={box.w} mode={mode} pal={pal} charts={widgets.heroCharts} />}
        </>
      )}
    </div>
  );
}

/** Below desktop width the top picks move under the chart instead of beside it. */
function Stacked({ board, width, mode, pal, charts }: { board: BoardData; width: number; mode: BoardMode; pal: Palette; charts: boolean }) {
  const pad = mode === "tablet" ? 14 : 10;
  const inner = width - pad * 2;
  const tablet = mode === "tablet";
  const k = tablet ? Math.max(0.92, Math.min(1.1, inner / 780)) : Math.max(0.96, Math.min(1.35, inner / 356));
  const heroW = tablet ? (inner - 12) / 2 : inner;
  const side = (list: Signal[], label: string) => {
    const picks = list.filter((s) => s.pick);
    if (!picks.length) return null;
    const rest = picks.slice(HERO_COUNT);
    const cw = (inner - 8) / 2;
    return (
      <section className="min-w-0" aria-label={label}>
        <h2 className={`tk mb-2 flex items-baseline gap-2 text-[17px] ${list[0].dir > 0 ? "text-up" : "text-down"}`}>
          {label} <span className="num text-[12px] text-muted">{list.length}</span>
        </h2>
        <div className="flex flex-col gap-2">
          {picks.slice(0, HERO_COUNT).map((s, i) => (
            <span key={s.id} className="static-hero block">
              <HeroCard sig={s} w={heroW} h={(i === 0 ? 152 : 106) * k} k={k} primary={i === 0} pal={pal} chart={charts} delay={null} style={{ position: "relative" }} />
            </span>
          ))}
        </div>
        {!tablet && rest.length > 0 && (
          <div className="mt-2 grid grid-cols-2 gap-2">
            {rest.map((s) => (
              <span key={s.id} className="relative block" style={{ height: 84 }}>
                <PickCard sig={s} x={0} y={0} w={cw} h={84} col={3} k={1.12} pal={pal} intro={false} />
              </span>
            ))}
          </div>
        )}
      </section>
    );
  };
  return (
    <div className={tablet ? "grid grid-cols-2 gap-3" : "flex flex-col gap-5"} style={{ padding: pad }}>
      {side(board.bulls, "Bullish")}
      {side(board.bears, "Bearish")}
    </div>
  );
}

function HoverLayer({ board, geo, pal }: { board: BoardData; geo: Geo; pal: Palette }) {
  const hover = useUi((s) => s.hover);
  const simulated = useMarket((s) => s.feed.mode === "SIMULATED");
  const sig = hover ? board.byId.get(hover) : undefined;
  return sig ? <HoverCard key={sig.id} sig={sig} geo={geo} pal={pal} simulated={simulated} /> : null;
}

/** Marks hovered cards straight on the DOM, so moving the pointer never re-renders the board. */
function useHighlight(rootRef: React.RefObject<HTMLDivElement | null>, board: BoardData) {
  useEffect(() => {
    const apply = () => {
      const el = rootRef.current;
      if (!el) return;
      const { hover, hoverSector } = useUi.getState();
      el.dataset.dim = hover || hoverSector ? "1" : "0";
      for (const n of el.querySelectorAll<HTMLElement>("[data-id]")) {
        const id = n.dataset.id!;
        n.classList.toggle("is-hot", hover ? id === hover : Boolean(hoverSector) && board.byId.get(id)?.inst.sector === hoverSector);
      }
    };
    apply();
    return useUi.subscribe((s, p) => {
      if (s.hover !== p.hover || s.hoverSector !== p.hoverSector) apply();
    });
  }, [rootRef, board]);
}

function useFonts(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    // Canvas text does not trigger font loading, so ask for the faces it uses.
    const need = ['700 14px "Barlow Condensed"', '700 10px "JetBrains Mono"', '600 10px "JetBrains Mono"', '400 10px "JetBrains Mono"', "700 10px Inter"];
    void Promise.allSettled(need.map((f) => document.fonts.load(f))).then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);
  return ready;
}

/** Plays the opening sequence on load, on market change and when replay is pressed. */
function useIntro(market: string): number | null {
  const replay = useUi((s) => s.replay);
  const [at, setAt] = useState<number | null>(() => (reduced() ? null : performance.now()));
  const first = useRef(true);
  useEffect(() => {
    if (reduced()) return;
    let raf = 0;
    if (!first.current) {
      // Drop the animation classes for a frame, or pressing replay midway would not restart them.
      raf = requestAnimationFrame(() => {
        setAt(null);
        raf = requestAnimationFrame(() => setAt(performance.now()));
      });
    }
    first.current = false;
    const t = setTimeout(() => setAt(null), INTRO.end + 60);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [replay, market]);
  return at;
}
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
