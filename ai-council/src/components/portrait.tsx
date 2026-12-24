import { useId, type ReactNode } from "react";

/**
 * Illustrated portraits. Every face is drawn here from shapes, in flat ink
 * like a screen print. They are drawings, not photographs, and none was made
 * from a photograph of the person.
 *
 * Shared frame, in a 200 × 220 box: face centred on x = 100, eyes at y = 104,
 * mouth at y = 140, chin near y = 160, light from the upper left.
 */

interface Skin {
  base: string;
  shade: string;
  light: string;
  lip: string;
}

const SKIN = {
  pale: { base: "#f2c9ab", shade: "#d79c7c", light: "#fbe0cb", lip: "#c0705f" },
  fair: { base: "#eebd98", shade: "#cf9069", light: "#f9d7bb", lip: "#b9685a" },
  olive: { base: "#deab80", shade: "#b98057", light: "#efc7a2", lip: "#a65f4f" },
  wheat: { base: "#d59c70", shade: "#ab7049", light: "#e8b98f", lip: "#9c5449" },
  tan: { base: "#cb8f62", shade: "#9f653f", light: "#e2ae82", lip: "#95504a" },
  brown: { base: "#bb8055", shade: "#8f5a37", light: "#d5a077", lip: "#8d4c42" },
} satisfies Record<string, Skin>;

interface Look {
  /** Height of the top of the head, where a masthead can sit. A bare head starts at 44. */
  crown?: number;
  skin: Skin;
  /** Half-widths of the face at the temple, cheek, jaw and chin, then the chin's height. */
  face?: [temple: number, cheek: number, jaw: number, chin: number, bottom: number];
  hair?: { back?: string; front?: string; strands?: string; color: string; sheen: string };
  brow: { color: string; weight: number; tilt?: number; lift?: number };
  eye?: { iris?: string; open?: number; bags?: boolean };
  nose?: number;
  mouth: "smile" | "grin" | "calm" | "stern";
  beard?: { kind: "full" | "stubble" | "goatee" | "moustache"; color: string; frost?: string; long?: number };
  glasses?: { shape: "square" | "oval" | "large" | "rimless"; color: string; weight: number };
  lines?: "some" | "many";
  scalp?: string;
  lipstick?: string;
  earrings?: string;
  wear: ReactNode;
}

const suit = (jacket: string, dark: string, shirt: string, tie?: string) => (
  <>
    <path d="M14 222C16 196 34 184 70 174L100 206 130 174C166 184 184 196 186 222Z" fill={jacket} />
    <path d="M78 168L100 214 122 168C116 180 84 180 78 168Z" fill={shirt} />
    <path d="M77 166L70 178 88 198 100 184ZM123 166L130 178 112 198 100 184Z" fill={shirt} />
    <path d="M77 166L70 178 88 198 100 184ZM123 166L130 178 112 198 100 184Z" fill="#000" opacity="0.07" />
    {tie && <path d="M95 184L105 184 107 191 113 222 87 222 93 191Z" fill={tie} />}
    <path d="M70 174L60 190 70 196 64 202 92 222 100 222 88 200ZM130 174L140 190 130 196 136 202 108 222 100 222 112 200Z" fill={dark} />
  </>
);
const tee = (color: string, dark: string) => (
  <>
    <path d="M12 222C14 196 34 186 74 172C80 186 120 186 126 172C166 186 186 196 188 222Z" fill={color} />
    <path d="M74 172C80 186 120 186 126 172L130 175C124 193 76 193 70 175Z" fill={dark} />
    <path d="M150 182C176 192 186 200 188 222L146 222C152 208 154 196 150 182Z" fill={dark} opacity="0.55" />
  </>
);
const openCollar = (color: string, dark: string, jacket?: [string, string]) => (
  <>
    <path d="M12 222C14 196 34 186 74 172L100 200 126 172C166 186 186 196 188 222Z" fill={jacket?.[0] ?? color} />
    {jacket && <path d="M76 170L62 180 84 222 116 222 138 180 124 170 100 202Z" fill={color} />}
    <path d="M76 166L66 179 86 201 100 190ZM124 166L134 179 114 201 100 190Z" fill={color} />
    <path d="M124 166L134 179 114 201 100 190ZM76 166L66 179 70 184 80 172Z" fill={dark} />
    {jacket ? <path d="M64 177L52 194 64 199 58 206 80 222 86 222ZM136 177L148 194 136 199 142 206 120 222 114 222Z" fill={jacket[1]} /> : <path d="M150 182C176 192 186 200 188 222L146 222C152 208 154 196 150 182Z" fill={dark} opacity="0.6" />}
  </>
);

const LOOKS: Record<string, Look> = {
  chairman: {
    crown: 31,
    skin: SKIN.wheat,
    face: [38, 38, 28, 13, 160],
    hair: {
      color: "#d5d6d8",
      sheen: "#f5f5f4",
      front: "M61 101C52 82 53 58 68 45C82 31 114 28 130 40C147 51 149 80 140 101C139 90 137 82 133 76C121 75 106 70 94 58C89 67 78 74 69 78C64 84 62 92 61 101Z",
      strands: "M94 58C104 50 118 48 130 55M94 58C101 45 116 40 128 44M90 60C82 58 72 62 66 70",
    },
    brow: { color: "#8d8c8d", weight: 1.15 },
    eye: { bags: true },
    nose: 1.12,
    mouth: "smile",
    beard: { kind: "moustache", color: "#c9cacd" },
    lines: "some",
    wear: openCollar("#a9c3e6", "#7f9cc6", ["#25324b", "#18233a"]),
  },
  strategist: {
    skin: SKIN.fair,
    face: [37, 37, 28, 14, 160],
    brow: { color: "#7a5940", weight: 1.05, tilt: 4 },
    eye: { iris: "#4a3a2c", open: 0.95 },
    nose: 1.05,
    mouth: "grin",
    lines: "some",
    scalp: "#a98568",
    wear: openCollar("#f2f0ea", "#cfcac0", ["#2a3345", "#1b2231"]),
  },
  financial_analyst: {
    crown: 36,
    skin: SKIN.pale,
    face: [37, 39, 33, 15, 161],
    hair: {
      color: "#eceae4",
      sheen: "#ffffff",
      front: "M61 98C52 80 56 55 74 44C90 34 118 35 131 45C146 56 148 80 139 98C139 86 135 74 128 66C114 62 98 58 86 52C78 58 68 70 66 78C63 86 62 92 61 98Z",
      strands: "M86 52C98 46 114 46 126 54M84 54C78 58 70 64 66 74",
    },
    brow: { color: "#e6e2da", weight: 1.7, tilt: -5 },
    eye: { iris: "#5b7086", open: 0.8, bags: true },
    nose: 1.15,
    mouth: "smile",
    glasses: { shape: "large", color: "#4a3b32", weight: 2.6 },
    lines: "many",
    wear: suit("#2c3242", "#1e2331", "#f6f4ef", "#c23b32"),
  },
  technical_architect: {
    crown: 36,
    skin: SKIN.pale,
    face: [37, 39, 32, 15, 159],
    hair: {
      color: "#b89064",
      sheen: "#d8b88c",
      front: "M62 95C56 74 60 52 76 43C92 34 114 35 127 44C141 54 144 74 138 95C137 84 133 74 126 68C120 66 116 70 108 66C98 60 86 62 76 69C69 75 65 84 62 95Z",
      strands: "M108 66C112 58 120 54 128 57M96 62C102 52 114 47 124 49M82 65C84 56 92 49 102 47",
    },
    brow: { color: "#a57f58", weight: 0.9 },
    eye: { iris: "#5b7f9b", open: 0.9 },
    mouth: "calm",
    glasses: { shape: "oval", color: "#5a5f66", weight: 1.7 },
    lines: "some",
    wear: openCollar("#3f6f8f", "#2d546f"),
  },
  market_researcher: {
    crown: 24,
    skin: SKIN.tan,
    face: [37, 37, 29, 14, 160],
    hair: {
      color: "#6d6b6d",
      sheen: "#c9c9cb",
      front: "M62 97C56 80 55 64 63 53C62 41 78 27 98 29C108 22 134 29 139 49C146 62 144 82 138 97C137 86 135 78 131 71C122 66 112 64 100 65C88 64 77 67 69 73C65 80 63 88 62 97Z",
      strands: "M74 64C74 52 82 42 92 38M88 62C90 48 100 38 112 36M104 62C108 50 118 44 128 46M120 65C124 57 130 54 136 58",
    },
    brow: { color: "#2e2523", weight: 1.35 },
    mouth: "calm",
    beard: { kind: "full", color: "#2f2826", frost: "#b9b6b5", long: 9 },
    glasses: { shape: "square", color: "#16161a", weight: 3.6 },
    wear: tee("#23262d", "#16181d"),
  },
  risk_analyst: {
    skin: SKIN.olive,
    face: [38, 38, 31, 15, 161],
    hair: {
      color: "#a9a5a0",
      sheen: "#d6d3ce",
      front: "M61 106C54 94 54 76 63 66C66 78 67 92 67 106ZM139 106C146 94 146 76 137 66C134 78 133 92 133 106Z",
    },
    brow: { color: "#57504a", weight: 1.55, tilt: 9 },
    eye: { open: 0.85, bags: true },
    nose: 1.2,
    mouth: "stern",
    beard: { kind: "full", color: "#a29d98", frost: "#e8e5e0", long: 7 },
    lines: "many",
    scalp: "#9b7453",
    wear: openCollar("#e8e3d8", "#c4bdaf", ["#3a3a3f", "#28282d"]),
  },
  customer_advocate: {
    crown: 30,
    skin: SKIN.wheat,
    face: [35, 35, 25, 11, 157],
    hair: {
      color: "#33231f",
      sheen: "#7a5143",
      back: "M50 168C38 128 40 64 68 42C88 27 118 28 135 43C160 66 161 128 150 168C143 180 130 178 124 168L76 168C70 178 57 180 50 168Z",
      front: "M64 114C58 92 62 68 90 48C90 62 80 76 71 88C67 95 65 105 64 114ZM90 48C100 58 120 58 130 78C135 88 137 102 136 114C147 92 147 60 126 43C106 29 78 32 65 50C52 70 54 98 64 114C61 92 68 66 90 48Z",
      strands: "M92 46C102 41 116 43 128 54M94 49C110 54 126 58 134 82M84 50C72 58 62 74 61 92",
    },
    brow: { color: "#3a2722", weight: 0.85, lift: 1 },
    nose: 0.92,
    mouth: "smile",
    lipstick: "#a8324a",
    earrings: "#f4efe6",
    wear: (
      <>
        <path d="M14 222C16 198 36 186 74 173C78 200 122 200 126 173C164 186 184 198 186 222Z" fill="#7b1e4b" />
        <path d="M126 173C164 186 184 198 186 222L120 222C134 208 136 190 126 173Z" fill="#5d1438" />
        <path d="M74 173C78 200 122 200 126 173L130 175C126 206 74 206 70 175Z" fill="#d9a441" />
      </>
    ),
  },
  execution_specialist: {
    crown: 38,
    skin: SKIN.wheat,
    face: [36, 36, 28, 13, 159],
    hair: {
      color: "#241c1a",
      sheen: "#51423c",
      front: "M63 98C58 76 62 40 100 38C138 40 142 76 137 98C136 86 134 76 130 69C122 62 112 61 100 61C88 61 78 62 70 69C66 76 64 86 63 98Z",
      strands: "M78 58C84 50 92 47 100 47M100 57C108 49 118 49 126 57",
    },
    brow: { color: "#241a17", weight: 1.35 },
    nose: 1.1,
    mouth: "grin",
    beard: { kind: "stubble", color: "#2a1d18" },
    wear: tee("#e9e6df", "#c9c4b9"),
  },
  innovation_expert: {
    crown: 34,
    skin: SKIN.fair,
    face: [38, 39, 34, 17, 161],
    hair: {
      color: "#5a4030",
      sheen: "#8d6a50",
      front: "M62 97C56 78 58 56 72 45C86 33 114 32 128 43C142 53 144 78 138 97C137 86 134 77 129 70C122 62 112 66 100 61C90 58 78 62 72 70C66 78 64 88 62 97Z",
      strands: "M76 62C78 52 88 44 98 43M94 58C98 48 110 42 120 45M112 61C116 53 124 51 131 56",
    },
    brow: { color: "#5a4030", weight: 1.05 },
    eye: { iris: "#5d7468", open: 0.86 },
    mouth: "calm",
    lines: "some",
    wear: openCollar("#26282e", "#191b20", ["#17181c", "#0f1013"]),
  },
  devils_advocate: {
    skin: SKIN.pale,
    face: [38, 39, 35, 16, 163],
    hair: {
      color: "#dedad2",
      sheen: "#f8f6f1",
      front: "M61 104C51 88 53 62 71 51C86 41 116 41 130 51C147 62 149 88 139 104C139 92 137 82 132 74C128 62 116 56 104 58C90 55 76 60 69 72C64 80 62 92 61 104Z",
      strands: "M104 58C112 50 124 54 131 62M100 56C90 50 78 54 70 64",
    },
    brow: { color: "#cfcac0", weight: 1.3, tilt: 7 },
    eye: { iris: "#5f6f7d", open: 0.72, bags: true },
    nose: 1.22,
    mouth: "stern",
    glasses: { shape: "large", color: "#26221f", weight: 3.8 },
    lines: "many",
    wear: suit("#3d3a38", "#2b2827", "#f3f0e8", "#34506e"),
  },
  nikhil_kamath: {
    crown: 27,
    skin: SKIN.wheat,
    face: [35, 35, 27, 13, 159],
    hair: {
      color: "#1f1816",
      sheen: "#5a4840",
      front: "M63 98C57 80 56 62 64 51C70 34 90 25 108 29C128 27 142 42 141 62C143 76 141 88 137 98C136 88 134 80 130 74C126 64 112 68 98 62C88 60 78 64 71 73C66 80 64 88 63 98Z",
      strands: "M80 62C80 48 92 37 106 36M98 60C102 46 116 38 130 44M114 63C118 54 128 50 137 55",
    },
    brow: { color: "#1f1613", weight: 1.4 },
    mouth: "smile",
    beard: { kind: "full", color: "#221916", long: 3 },
    wear: tee("#2f3a34", "#212a25"),
  },
  harsh_mariwala: {
    skin: SKIN.olive,
    face: [36, 36, 28, 13, 163],
    hair: {
      color: "#bcb9b5",
      sheen: "#e6e4e0",
      front: "M61 106C52 90 53 66 67 53C80 41 120 41 133 53C147 66 148 90 139 106C139 92 137 82 133 73C128 60 116 52 100 51C84 52 72 60 67 73C63 82 61 92 61 106Z",
      strands: "M72 62C80 52 92 47 104 47M128 62C122 53 114 49 106 48",
    },
    brow: { color: "#77706a", weight: 1.1, tilt: 2 },
    eye: { bags: true, open: 0.9 },
    nose: 1.1,
    mouth: "calm",
    lines: "many",
    wear: openCollar("#8db7e8", "#6794cb", ["#2b3a4c", "#1e2a39"]),
  },
  shantanu_deshpande: {
    skin: SKIN.tan,
    face: [38, 38, 30, 14, 160],
    brow: { color: "#231916", weight: 1.35 },
    mouth: "smile",
    beard: { kind: "full", color: "#1f1716", frost: "#8d8785", long: 11 },
    glasses: { shape: "rimless", color: "#d9d3c7", weight: 1.2 },
    scalp: "#8f5a37",
    wear: tee("#17181c", "#0e0f12"),
  },
  indra_nooyi: {
    crown: 30,
    skin: SKIN.brown,
    face: [35, 36, 26, 12, 157],
    hair: {
      color: "#231917",
      sheen: "#5e4740",
      back: "M55 140C43 110 44 62 68 43C88 28 116 28 133 43C157 62 157 110 146 140C140 149 131 144 132 134L68 134C69 144 60 149 55 140Z",
      front: "M64 112C58 92 61 70 84 52C86 64 78 78 70 88C66 95 65 104 64 112ZM84 52C94 60 118 58 130 78C135 88 137 100 136 112C148 92 148 58 126 42C106 28 78 31 65 48C52 66 54 94 64 112C61 92 66 68 84 52Z",
      strands: "M86 50C98 42 114 43 126 54M90 53C106 56 124 58 134 80M80 53C70 60 62 74 61 92",
    },
    brow: { color: "#2a1b17", weight: 0.95, lift: 1 },
    nose: 1.02,
    mouth: "grin",
    lipstick: "#b23a3f",
    earrings: "#e3b04b",
    lines: "some",
    wear: (
      <>
        <path d="M14 222C16 198 36 186 74 173C80 192 120 192 126 173C164 186 184 198 186 222Z" fill="#1f4f8b" />
        <path d="M70 175C58 190 66 210 84 222L122 222C100 212 84 196 80 172Z" fill="#e9a23b" />
        <path d="M130 175C146 190 138 212 116 222L98 222C116 210 124 194 122 172Z" fill="#c67f22" />
      </>
    ),
  },
  satya_nadella: {
    skin: SKIN.tan,
    face: [36, 34, 26, 12, 161],
    brow: { color: "#3a2a24", weight: 1.1 },
    mouth: "smile",
    glasses: { shape: "square", color: "#1a1a1e", weight: 2.6 },
    lines: "some",
    scalp: "#6e4a33",
    wear: openCollar("#33507d", "#243b61"),
  },
  werner_vogels: {
    skin: SKIN.pale,
    face: [40, 41, 35, 17, 161],
    brow: { color: "#8b7a6b", weight: 1.25 },
    eye: { iris: "#5b7f9b", open: 0.9 },
    nose: 1.12,
    mouth: "grin",
    beard: { kind: "goatee", color: "#a9a099", frost: "#dcd6cf", long: 5 },
    glasses: { shape: "square", color: "#22252b", weight: 2.8 },
    scalp: "#c79a7c",
    lines: "some",
    wear: tee("#1b1c20", "#101114"),
  },
};

/** Ink colour behind each person. It follows them through the whole app. */
const COLORS: Record<string, string> = {
  chairman: "#f0b13c",
  strategist: "#f27f3d",
  financial_analyst: "#86bd6f",
  technical_architect: "#7fc4e6",
  market_researcher: "#43b99b",
  risk_analyst: "#c3c64a",
  customer_advocate: "#f08db2",
  execution_specialist: "#ee5d55",
  innovation_expert: "#a394ee",
  devils_advocate: "#e8dcc2",
  nikhil_kamath: "#5f93ee",
  harsh_mariwala: "#4bb8cf",
  shantanu_deshpande: "#f5d047",
  indra_nooyi: "#cf7fcb",
  satya_nadella: "#6fd0c4",
  werner_vogels: "#f39a86",
};
/** The bust frame inside the drawing. */
const FRAME = { top: 18, height: 204, bottom: 222 };
const SPARE = ["#9fb4c7", "#d3a27f", "#a9c08a", "#c4a3cf", "#d8c06f"];

/** How much of a bust's height is below the top of the head, from 0 to 1. */
export const headTop = (agentId: string) => (FRAME.bottom - (LOOKS[agentId]?.crown ?? 44)) / FRAME.height;

export function colorOf(agentId: string): string {
  if (COLORS[agentId]) return COLORS[agentId];
  let hash = 0;
  for (const char of agentId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return SPARE[hash % SPARE.length];
}

function outline([temple, cheek, jaw, chin, bottom]: NonNullable<Look["face"]>, top = 44): string {
  const side = (s: 1 | -1) => {
    const x = (n: number) => (100 + s * n).toFixed(1);
    return { x };
  };
  const r = side(1).x;
  const l = side(-1).x;
  return [
    `M100 ${top}`,
    `C${r(temple * 0.72)} ${top} ${r(temple)} ${top + 20} ${r(temple)} 92`,
    `C${r(temple)} 106 ${r(cheek + 1)} 112 ${r(cheek)} 122`,
    `C${r(cheek - 1.5)} 135 ${r(jaw + 4)} 143 ${r(jaw)} 148`,
    `C${r(jaw - 7)} 156 ${r(chin + 3)} ${bottom} 100 ${bottom}`,
    `C${l(chin + 3)} ${bottom} ${l(jaw - 7)} 156 ${l(jaw)} 148`,
    `C${l(jaw + 4)} 143 ${l(cheek - 1.5)} 135 ${l(cheek)} 122`,
    `C${l(cheek + 1)} 112 ${l(temple)} 106 ${l(temple)} 92`,
    `C${l(temple)} ${top + 20} ${l(temple * 0.72)} ${top} 100 ${top}Z`,
  ].join("");
}

const BEARD_FULL = "M56 100C62 112 66 124 73 128C79 130 84 127 89 124.5C93 122.5 97 123 100 124.5C103 123 107 122.5 111 124.5C116 127 121 130 127 128C134 124 138 112 144 100L150 176 50 176Z";
const GOATEE = "M80 150C78 138 81 129 90 126C94 124.5 98 125 100 126.5C102 125 106 124.5 110 126C119 129 122 138 120 150C120 162 112 172 100 172C88 172 80 162 80 150Z";
const MOUSTACHE = "M77 137C80 128 92 124 100 128.5C108 124 120 128 123 137C116 135.5 108 133.5 100 134.5C92 133.5 84 135.5 77 137Z";

function Eye({ x, look, lid, delay }: { x: number; look: Look; lid: string; delay: string }) {
  const { iris = "#3b2618", open = 1 } = look.eye ?? {};
  const h = 5.4 * open;
  const almond = `M-8.4 0.6C-5 ${-h} 4 ${-h - 0.4} 8.4 0.2C4.6 ${h * 0.78} -4.4 ${h * 0.84} -8.4 0.6Z`;
  return (
    <g transform={`translate(${x} 104)`}>
      <path d={almond} fill="#fbf6ee" />
      <circle cx="0.4" cy="-0.4" r={3.9} fill={iris} />
      <circle cx="0.4" cy="-0.4" r={1.9} fill="#120c0a" />
      <circle cx="-1.1" cy="-1.9" r={1.1} fill="#fff" />
      <path d={`M-9.4 1C-5.4 ${-h - 1.2} 4.4 ${-h - 1.6} 9.4 0.2C4.6 ${-h + 1.4} -4.6 ${-h + 1.6} -9.4 1Z`} fill="#22150f" />
      <g className="lid" style={{ animationDelay: delay }}>
        <path d="M-10 -6.4C-5 -9 5 -9 10 -6.4L9.8 1.6C5 5.6 -5 5.6 -9.8 1.6Z" fill={lid} />
        <path d="M-9.8 1.6C-5 5.6 5 5.6 9.8 1.6" fill="none" stroke="#22150f" strokeWidth="1.6" />
      </g>
    </g>
  );
}

function Mouth({ look }: { look: Look }) {
  const lip = look.lipstick ?? look.skin.lip;
  const hair = look.beard && look.beard.kind !== "stubble";
  const closed = {
    smile: (
      <>
        <path d="M84 137.5C90 136 95 135.2 100 136.6C105 135.2 110 136 116 137.5C112 145.5 106 148.4 100 148.4C94 148.4 88 145.5 84 137.5Z" fill={lip} />
        <path d="M86.5 138.6C93 139 107 139 113.5 138.6C109.6 143.2 105 144.6 100 144.6C95 144.6 90.4 143.2 86.5 138.6Z" fill="#fffaf2" />
      </>
    ),
    grin: (
      <>
        <path d="M81 136C88 134.8 95 134.2 100 135.4C105 134.2 112 134.8 119 136C115.4 147 108 151 100 151C92 151 84.6 147 81 136Z" fill={lip} />
        <path d="M84 137.4C93 138 107 138 116 137.4C111.6 144.8 106.4 147 100 147C93.6 147 88.4 144.8 84 137.4Z" fill="#fffaf2" />
      </>
    ),
    calm: (
      <>
        <path d="M86 140C91 137.4 96 136.6 100 138C104 136.6 109 137.4 114 139.6C110 145.6 105 146.8 100 146.8C95 146.8 90 145.6 86 140Z" fill={lip} />
        <path d="M85.4 140C92 141.4 106 141.8 114.8 139.2" fill="none" stroke="#3a1712" strokeOpacity="0.75" strokeWidth="1.5" strokeLinecap="round" />
      </>
    ),
    stern: (
      <>
        <path d="M86 141.4C91 138.4 96 137.6 100 138.8C104 137.6 109 138.4 114 141.4C110 145.8 105 146.4 100 146.4C95 146.4 90 145.8 86 141.4Z" fill={lip} />
        <path d="M85.4 142.2C92 140.2 108 140.2 114.6 142.2" fill="none" stroke="#3a1712" strokeOpacity="0.8" strokeWidth="1.6" strokeLinecap="round" />
      </>
    ),
  }[look.mouth];
  return (
    <>
      <g className="mouth-rest">{closed}</g>
      <g className="mouth-open">
        <path d="M86 137.6C91 135.6 96 135 100 136.2C104 135 109 135.6 114 137.6C113 148 107 153 100 153C93 153 87 148 86 137.6Z" fill={lip} />
        <path d="M88.6 139C94 138 106 138 111.4 139C110.6 146.6 106 150 100 150C94 150 89.4 146.6 88.6 139Z" fill="#3c100e" />
        <path d="M89.4 139C94 138 106 138 110.6 139C109.6 141.6 105 142.4 100 142.4C95 142.4 90.4 141.6 89.4 139Z" fill="#fffaf2" />
        <path d="M94 148.6C96 145.6 104 145.6 106 148.6C104.4 149.8 102 150 100 150C98 150 95.6 149.8 94 148.6Z" fill="#c25a55" />
      </g>
      {!hair && <path d="M92 153.5C96 155.4 104 155.4 108 153.5" fill="none" stroke={look.skin.shade} strokeWidth="1.8" strokeLinecap="round" />}
    </>
  );
}

function Glasses({ shape, color, weight }: NonNullable<Look["glasses"]>) {
  const lens = {
    square: "M-14.5 -9C-14.5 -11 -13 -12 -11 -12L11 -12C13 -12 14 -11 14 -9L13 5C12.6 9 10 11 6 11L-6 11C-11 11 -13.6 9 -14 5Z",
    large: "M-15.5 -10C-15.5 -12 -14 -13 -12 -13L12 -13C14 -13 15 -12 15 -10L14 7C13.4 12 10 14 5 14L-6 14C-12 14 -14.6 12 -15 7Z",
    oval: "M-13 -1C-13 -7 -8 -9 0 -9C8 -9 13 -7 13 -1C13 6 7 9 0 9C-7 9 -13 6 -13 -1Z",
    rimless: "M-13 -7L13 -7C13 4 9 9 0 9C-9 9 -13 4 -13 -7Z",
  }[shape];
  return (
    <g>
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${100 + side * 17.5} 104)`}>
          <path d={lens} fill="#eaf4f6" fillOpacity="0.13" stroke={color} strokeWidth={weight} strokeLinejoin="round" />
          <path d="M-9 -5L-3 -8 -9 4Z" fill="#fff" fillOpacity="0.28" />
        </g>
      ))}
      <path d="M95.5 101C98 98.6 102 98.6 104.5 101" fill="none" stroke={color} strokeWidth={weight * 0.9} />
      <path d="M68.5 100L61 98M131.5 100L139 98" stroke={color} strokeWidth={weight * 0.9} strokeLinecap="round" />
    </g>
  );
}

interface PortraitProps {
  agentId: string;
  /** Moves the mouth. Only set it while words are really arriving or being read out. */
  talking?: boolean;
  /** "face" fills the frame with the head, "bust" includes the shoulders. */
  crop?: "face" | "bust";
  className?: string;
}

const VIEW = { face: "36 24 128 144", bust: `4 ${FRAME.top} 192 ${FRAME.height}` };

export function Portrait({ agentId, talking = false, crop = "bust", className = "" }: PortraitProps) {
  const id = useId();
  const look = LOOKS[agentId];
  if (!look) return <Unknown crop={crop} className={className} />;
  const { skin, hair, brow, beard, glasses } = look;
  const face = look.face ?? [37, 37, 29, 14, 160];
  const head = outline(face);
  const [temple, , , , bottom] = face;
  const nose = look.nose ?? 1;
  let seed = 0;
  for (const char of agentId) seed = (seed * 31 + char.charCodeAt(0)) % 997;
  const delay = `${-(seed % 60) / 10}s`;
  const browShape = `M-11.5 ${2 * brow.weight}C-6 ${-3.4 * brow.weight} 4 ${-4.4 * brow.weight} 12 0.6C5 ${-1 * brow.weight} -4 ${0.6 * brow.weight} -11.5 ${2 * brow.weight + 1}Z`;
  const browY = 91.5 - (brow.lift ?? 0) - (glasses?.shape === "large" || glasses?.shape === "square" ? 1.5 : 0);

  return (
    <svg viewBox={VIEW[crop]} className={`portrait ${talking ? "talking" : ""} ${className}`} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMax slice">
      <defs>
        <clipPath id={`${id}h`}>
          <path d={head} />
        </clipPath>
        <clipPath id={`${id}b`}>
          <path d={outline([temple + 1, face[1] + 1, face[2] + 1.5, face[3] + 2, bottom + (beard?.long ?? 1)])} />
        </clipPath>
      </defs>
      {hair?.back && <path d={hair.back} fill={hair.color} />}
      <g className="body">
        <path d="M80 138L80 164C78 172 72 176 66 178L100 208 134 178C128 176 122 172 120 164L120 138Z" fill={skin.shade} />
        <path d="M80 146L80 164C78 172 72 176 66 178L88 197C92 184 92 170 90 158Z" fill={skin.base} />
        {look.wear}
      </g>
      <g className="head">
        <ellipse cx={100 - temple} cy="109" rx="6" ry="11" fill={skin.base} />
        <ellipse cx={100 + temple} cy="109" rx="6" ry="11" fill={skin.shade} />
        <path d={head} fill={skin.base} />
        <g clipPath={`url(#${id}h)`}>
          <path d="M126 40C134 66 121 88 130 108C133 124 122 144 106 164L160 176 160 40Z" fill={skin.shade} opacity="0.62" />
          <path d="M66 74C70 60 82 51 96 50C86 58 78 68 76 82C72 88 66 84 66 74Z" fill={skin.light} opacity="0.75" />
          <path d="M68 116C72 124 82 126 88 121C82 118 74 114 68 116Z" fill={skin.light} opacity="0.7" />
          <path d="M71 96C77 89 90 90 95 98C91 95.5 77 95 71 96ZM129 96C123 89 110 90 105 98C109 95.5 123 95 129 96Z" fill={skin.shade} opacity="0.6" />
          {look.scalp && <path d="M60 92C60 60 74 42 100 42C126 42 140 60 140 92C136 74 128 60 116 54C108 50 92 50 84 54C72 60 64 74 60 92Z" fill={look.scalp} opacity="0.3" />}
          {beard?.kind === "stubble" && <path d={BEARD_FULL} fill={beard.color} opacity="0.26" />}
          {beard?.kind === "goatee" && <path d={BEARD_FULL} fill={beard.color} opacity="0.35" />}
          {look.lines && (
            <g fill="none" stroke={skin.shade} strokeWidth="1.5" strokeLinecap="round">
              <path d="M84 125C80 129 78 134 78 139M116 125C120 129 122 134 122 139" />
              {look.lines === "many" && <path d="M80 74C92 71 108 71 120 74M83 81C93 78.6 107 78.6 117 81M98 88L98 94M103 88L103 94M69 108C67 110 66 112 66 114M131 108C133 110 134 112 134 114M74 146C77 150 80 153 84 155M126 146C123 150 120 153 116 155" strokeOpacity="0.8" />}
            </g>
          )}
          {look.eye?.bags && <path d="M75 111C80 115 88 115 92 111M108 111C112 115 120 115 125 111" fill="none" stroke={skin.shade} strokeWidth="1.6" strokeLinecap="round" />}
        </g>
        <g clipPath={`url(#${id}b)`}>
          {beard?.kind === "full" && (
            <>
              <path d={BEARD_FULL} fill={beard.color} />
              <path d="M128 128C130 140 122 156 106 176L156 176 146 100Z" fill="#000" opacity="0.22" />
              {beard.frost && <path d="M87 151C91 156 94 153.5 100 153.5C106 153.5 109 156 113 151C117 158 112 170 106 178L94 178C88 170 83 158 87 151ZM64 118C66 131 71 142 79 150C74 149 66 142 62 126Z" fill={beard.frost} opacity="0.5" />}
            </>
          )}
          {beard?.kind === "goatee" && (
            <>
              <path d={GOATEE} fill={beard.color} />
              {beard.frost && <path d="M89 152C93 156 107 156 111 152C114 160 108 169 104 174L96 174C92 169 86 160 89 152Z" fill={beard.frost} opacity="0.6" />}
            </>
          )}
        </g>
        <Eye x={82.5} look={look} lid={skin.base} delay={delay} />
        <Eye x={117.5} look={look} lid={skin.shade} delay={delay} />
        <path d={browShape} fill={brow.color} transform={`translate(82 ${browY}) rotate(${brow.tilt ?? 0})`} />
        <path d={browShape} fill={brow.color} transform={`translate(118 ${browY}) scale(-1 1) rotate(${brow.tilt ?? 0})`} />
        <g transform={`translate(100 0) scale(${nose} 1) translate(-100 0)`}>
          <path d="M102 97C105 108 109 117 110.5 122C110 127 104 128.5 100 128.5C102 126 104.5 124 103.5 118C102.6 112 101 104 102 97Z" fill={skin.shade} />
          <path d="M97 100C95.6 108 95 113 94.6 118C96 119.4 98 119 99 117C99 111 98.4 105 97 100Z" fill={skin.light} opacity="0.7" />
          <path d="M90 122.5C90 126.5 93.6 127 96 126.2C98.6 128.8 101.8 128.8 104.2 126.2C106.6 127 110.2 126.5 110.4 122.5" fill="none" stroke={skin.shade} strokeWidth="2" strokeLinecap="round" />
        </g>
        {beard?.kind === "moustache" && <path d={MOUSTACHE} fill={beard.color} />}
        <Mouth look={look} />
        {beard?.kind === "moustache" && <path d={MOUSTACHE} fill={beard.color} transform="translate(0 -1.6)" />}
        {beard && (beard.kind === "full" || beard.kind === "goatee") && <path d={MOUSTACHE} fill={beard.color} transform="translate(100 131) scale(0.98 0.86) translate(-100 -132)" />}
        {hair?.front && <path d={hair.front} fill={hair.color} />}
        {hair?.strands && <path d={hair.strands} fill="none" stroke={hair.sheen} strokeWidth="2.2" strokeLinecap="round" opacity="0.6" />}
        {glasses && <Glasses {...glasses} />}
        {look.earrings && <path d={`M${100 - temple - 2} 122a2.8 2.8 0 1 0 0.1 0ZM${100 + temple + 2} 122a2.8 2.8 0 1 0 0.1 0Z`} fill={look.earrings} />}
      </g>
    </svg>
  );
}

/** Experts the user made have no face, so they get a plain bust. */
function Unknown({ crop, className }: { crop: "face" | "bust"; className: string }) {
  return (
    <svg viewBox={VIEW[crop]} className={className} aria-hidden="true" focusable="false" preserveAspectRatio="xMidYMax slice">
      <path d="M12 222C14 194 40 184 82 174L82 158C70 148 64 128 64 102C64 66 78 48 100 48C122 48 136 66 136 102C136 128 130 148 118 158L118 174C160 184 186 194 188 222Z" fill="#0f2426" />
      <path d="M118 158C130 148 136 128 136 102C136 66 122 48 100 48C118 58 122 80 118 104C116 130 112 148 104 160L104 222L188 222C186 194 160 184 118 174Z" fill="#000" opacity="0.3" />
    </svg>
  );
}
