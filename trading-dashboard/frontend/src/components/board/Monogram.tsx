import type { Instrument } from "@/lib/types";
import { hash } from "@/lib/sim/rng";

/** Flat tile colours. Company logos are trademarks, so tiles carry initials instead. */
const FIXED: Record<string, [string, string]> = {
  SWIGGY: ["#fc5200", "#fff"], TMPV: ["#1d4ed8", "#fff"], BSE: ["#f1efe8", "#1c1c24"], PATANJALI: ["#f1efe8", "#1c1c24"],
  UJJIVANSFB: ["#1b1220", "#fff"], PIIND: ["#eceaf8", "#3a35c4"],
};
const TILES: [string, string][] = [["#1d4ed8", "#fff"], ["#f1efe8", "#1c1c24"], ["#0f766e", "#fff"], ["#7c3aed", "#fff"], ["#b45309", "#fff"], ["#1b1220", "#fff"], ["#0369a1", "#fff"]];

export function Monogram({ inst, size }: { inst: Instrument; size: number }) {
  const [bg, fg] = FIXED[inst.symbol] ?? TILES[hash(inst.symbol) % TILES.length];
  return (
    <span className="mono-tile" style={{ width: size, height: size, borderRadius: size * 0.2, background: bg, color: fg, fontSize: size * 0.46 }} aria-hidden>
      {inst.symbol.replace(/[^A-Z0-9]/gi, "").slice(0, 2)}
    </span>
  );
}
