import React from "react";
import { useCurrentFrame } from "remotion";
import { CUES } from "../data/timeline";
import { FlowArrow } from "../components/FlowArrow";
import { fadeAfter, lerp, pop, ramp, rampCue, sceneEnd, sceneStart, springAt } from "../lib/anim";
import { CowShed, DungPile, Field, House } from "./Buildings";
import { Cook, Cow, Farmer } from "./Characters";
import { COLORS, LAYOUT, WORLD } from "./constants";
import { Digester, DigesterState } from "./Digester";
import { Landscape, SoilCutaway } from "./Landscape";

const G = WORLD.ground;

/** Red "NO" stamp prop (LPG cylinder / firewood) that pops in and gets crossed. */
const CrossedProp: React.FC<{ x: number; k: number; cross: number; kind: "lpg" | "wood" }> = ({ x, k, cross, kind }) => {
  if (k <= 0.01) return null;
  return (
    <g transform={`translate(${x} ${G}) scale(${k})`}>
      {kind === "lpg" ? (
        <g>
          <rect x={-38} y={-150} width={76} height={150} rx={30} fill="#d8302a" stroke={COLORS.ink} strokeWidth={4} />
          <rect x={-22} y={-178} width={44} height={30} rx={6} fill="#d8302a" stroke={COLORS.ink} strokeWidth={4} />
          <rect x={-30} y={-110} width={60} height={30} fill="#f4f1ea" opacity={0.85} />
          <text x={0} y={-88} textAnchor="middle" fontFamily="Poppins" fontWeight={800} fontSize={20} fill="#d8302a">LPG</text>
        </g>
      ) : (
        <g>
          {[0, 1, 2, 3, 4].map((i) => (
            <rect key={i} x={-80 + (i % 3) * 8} y={-26 - i * 22} width={160} height={22} rx={11} fill={i % 2 ? "#8b5a2b" : "#a0693a"} stroke={COLORS.ink} strokeWidth={4} />
          ))}
          <path d="M -40 -140 q 20 -40 0 -80 M 20 -140 q 20 -40 0 -80" stroke="#7d7d7d" strokeWidth={14} fill="none" strokeLinecap="round" opacity={0.7} />
        </g>
      )}
      {cross > 0.01 && (
        <g transform={`translate(0 -90) scale(${cross})`}>
          <path d="M -80 -80 L 80 80 M 80 -80 L -80 80" stroke="#ffffff" strokeWidth={44} strokeLinecap="round" />
          <path d="M -80 -80 L 80 80 M 80 -80 L -80 80" stroke="#e8262a" strokeWidth={28} strokeLinecap="round" />
        </g>
      )}
    </g>
  );
};

/** Big closed-loop arrows for the summary (world space). */
export const LOOP_ARROWS = [
  { id: "l1", cue: "sum1", d: "M 880 1560 Q 990 1400 1080 1540" },
  { id: "l1b", cue: "sum1", d: `M 1140 1760 Q 1300 2000 1440 2150` },
  { id: "l2", cue: "sum2", d: "M 1520 1990 C 1460 1820 1560 1520 1690 1460" },
  { id: "l3", cue: "sum3", d: "M 2000 2300 C 2200 2200 2200 1900 2180 1760" },
  { id: "l3b", cue: "sum3", d: "M 2320 1640 Q 2480 1480 2660 1520" },
  { id: "l4", cue: "sum4", d: "M 2700 1300 C 2450 600 900 560 360 1110" },
  { id: "l5", cue: "sum4", d: "M 520 1520 Q 700 1430 860 1590" },
] as const;

export const World: React.FC = () => {
  const f = useCurrentFrame();
  const inHook = f < sceneStart("problem");

  // ---- kitchen
  const flame = inHook ? pop(f, "hookFlame") * (1 - ramp(f, sceneStart("problem") - 4, 4)) : springAt(f, CUES.gasIgnite, { damping: 9 });
  const steam = inHook ? rampCue(f, "hookFlame", 20) : rampCue(f, "gasIgnite", 30, 10);

  // ---- dung pile
  const pile =
    f < CUES.inPour ? 1 : f < CUES.ferDung ? lerp(1, 0.35, rampCue(f, "inPour", 24)) : lerp(0.35, 1.1, pop(f, "ferDung"));
  const problemEnd = sceneEnd("problem");
  const flies = f >= CUES.probFlies ? pop(f, "probFlies") * fadeAfter(f, problemEnd + 20, 12) : 0;
  const stink = f >= CUES.probStink ? rampCue(f, "probStink", 10) * fadeAfter(f, problemEnd + 10, 12) : 0;
  const methane = f >= CUES.probMethane ? rampCue(f, "probMethane", 10) * fadeAfter(f, problemEnd + 10, 15) : 0;

  // ---- farmer
  const walk = rampCue(f, "inRavi", 26, -10);
  const farmerX = lerp(LAYOUT.farmer.x, 975, walk);
  const pour = rampCue(f, "inPour", 12) * (1 - rampCue(f, "inPour", 14, 50));
  const carry = f >= CUES.inRavi - 10 && f < CUES.inPour + 70 ? Math.min(1, (f - CUES.inRavi + 10) / 8) : 0;

  // ---- digester state
  const d: DigesterState = inHook
    ? { reveal: 0, inletFill: 0, inFlow: 0, outFlow: 0, outletLevel: 0.5, bacteria: 1, happy: 1, bubbles: 1, gasFill: 1, gasFlow: 1, channel: 1 }
    : {
        reveal: f >= CUES.solLabel ? pop(f, "solLabel") * fadeAfter(f, CUES.solLabel + 30, 25) : 0,
        inletFill: f >= CUES.inKg ? 1 : 0,
        inFlow: f >= CUES.inPour ? rampCue(f, "inPour", 8) * fadeAfter(f, CUES.inPour + 70, 15) + (f >= CUES.slPush ? rampCue(f, "slPush", 8) * fadeAfter(f, sceneEnd("slurry"), 10) : 0) : 0,
        outFlow: f >= CUES.slPush ? rampCue(f, "slPush", 8, 6) * fadeAfter(f, sceneEnd("fertilizer"), 10) : 0,
        outletLevel: lerp(0.3, 0.92, rampCue(f, "slOut", 30)),
        bacteria: f >= CUES.bacAppear ? pop(f, "bacAppear") : 0,
        happy: rampCue(f, "bacHappy", 8),
        bubbles: f >= CUES.bacFeast ? rampCue(f, "bacFeast", 15) : 0,
        gasFill: f >= CUES.gasFill ? rampCue(f, "gasFill", 45) : 0,
        gasFlow: f >= CUES.gasFlow ? rampCue(f, "gasFlow", 6) : 0,
        channel: f >= CUES.ferFlow ? rampCue(f, "ferFlow", 30) : 0,
      };

  const happyCows = f >= CUES.ferCows ? rampCue(f, "ferCows", 6) * fadeAfter(f, sceneEnd("fertilizer"), 10) : 0;
  const grow = inHook ? 1 : lerp(0.15, 1, rampCue(f, "ferGrow", 40));
  const milkCans = f >= CUES.ferMilk || inHook ? 3 : 2;

  // ---- scene flow arrows (world space)
  const arrowWin = (start: number, len: number) => (f >= start ? ramp(f, start, 14) * fadeAfter(f, start + len, 10) : 0);
  const sumP = (c: string) => (f >= (CUES as Record<string, number>)[c] ? ramp(f, (CUES as Record<string, number>)[c] - 4, 18) : 0);
  const sumFade = fadeAfter(f, sceneEnd("summary") - 4, 12);

  return (
    <svg width={WORLD.width} height={WORLD.height} viewBox={`${WORLD.minX} ${WORLD.minY} ${WORLD.width} ${WORLD.height}`} style={{ position: "absolute", left: WORLD.minX, top: WORLD.minY, overflow: "visible" }}>
      <Landscape />
      <CowShed milkCans={milkCans} />
      {LAYOUT.cows.map((c, i) => (
        <Cow key={i} x={c.x} color={c.color} phase={i * 37} happy={happyCows} />
      ))}
      <Field grow={grow} />
      <House flame={flame} steam={steam} />
      <Cook x={1555} stir={flame} />
      <CrossedProp x={1395} kind="lpg" k={f >= CUES.cookLpg && f < sceneEnd("cooking") + 12 ? pop(f, "cookLpg") * fadeAfter(f, sceneEnd("cooking"), 10) : 0} cross={f >= CUES.cookLpg ? pop(f, "cookLpg", 6) : 0} />
      <CrossedProp x={1150} kind="wood" k={f >= CUES.cookWood && f < sceneEnd("cooking") + 12 ? pop(f, "cookWood") * fadeAfter(f, sceneEnd("cooking"), 10) : 0} cross={f >= CUES.cookWood ? pop(f, "cookWood", 6) : 0} />
      <SoilCutaway />
      <Digester s={d} />
      <DungPile size={pile} flies={flies} stink={stink} methane={methane} />
      <Farmer x={farmerX} pose={pour} carry={carry} />

      {/* explainer arrows */}
      <FlowArrow id="pour" d="M 1000 1440 Q 1060 1430 1085 1560" progress={arrowWin(CUES.inPour - 4, 60)} color="#ffd23f" width={16} />
      <FlowArrow id="pourDown" d="M 1150 1760 L 1330 2420" progress={arrowWin(CUES.inPour + 6, 60)} color="#ffd23f" width={16} />
      <FlowArrow id="methaneUp" d="M 1040 1560 C 1100 1400 1000 1250 1060 1080" progress={arrowWin(CUES.probMethane, 120)} color="#e8262a" width={18} />
      <FlowArrow id="gasUp" d="M 1540 2060 L 1540 1800 Q 1540 1690 1620 1690" progress={arrowWin(CUES.gasFlow - 2, 80)} color="#ffd23f" width={18} />
      <FlowArrow id="pushIn" d="M 1130 1780 L 1300 2400" progress={arrowWin(CUES.slPush, 90)} color="#ffffff" width={18} />
      <FlowArrow id="pushOut" d="M 1870 2440 L 2050 1880" progress={arrowWin(CUES.slPush + 10, 90)} color="#ffffff" width={18} />
      <FlowArrow id="toField" d="M 2320 1650 Q 2420 1580 2560 1600" progress={arrowWin(CUES.ferFlow, 50)} color="#7CFC6a" width={18} />

      {/* closed loop */}
      {LOOP_ARROWS.map((a) => (
        <FlowArrow key={a.id} id={a.id} d={a.d} progress={sumP(a.cue)} color="#ffd23f" width={30} opacity={sumFade} />
      ))}
    </svg>
  );
};
