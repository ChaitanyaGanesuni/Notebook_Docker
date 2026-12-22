import type { Theme } from "@/lib/store/prefs";

/** Canvas colours as "r,g,b" triplets so alpha can be applied at the call site. */
export interface Palette {
  dark: boolean;
  bg: string;
  ink: string;
  dim: string;
  green: string;
  greenHi: string;
  greenLo: string;
  red: string;
  redHi: string;
  redLo: string;
  blue: string;
  amber: string;
  vwap: string;
  tagBg: string;
  tagInk: string;
  plate: string;
  /** Paths of the bullish picks. */
  path: string;
  /** Spine bars. */
  barUp: string;
  barDn: string;
}

export const PALETTES: Record<Theme, Palette> = {
  dark: {
    dark: true, bg: "6,6,14", ink: "255,255,255", dim: "148,152,172",
    green: "74,222,112", greenHi: "168,255,188", greenLo: "52,148,104",
    red: "236,48,86", redHi: "255,150,166", redLo: "150,38,74",
    blue: "66,84,255", amber: "250,176,32", vwap: "116,190,255",
    tagBg: "240,240,236", tagInk: "38,40,48", plate: "3,5,9",
    path: "126,228,150", barUp: "104,196,144", barDn: "178,66,96",
  },
  light: {
    dark: false, bg: "244,245,249", ink: "18,20,32", dim: "92,98,118",
    green: "22,148,72", greenHi: "8,112,50", greenLo: "74,168,118",
    red: "212,28,66", redHi: "164,12,46", redLo: "214,96,124",
    blue: "76,92,240", amber: "190,112,0", vwap: "20,104,196",
    tagBg: "26,28,38", tagInk: "245,246,250", plate: "255,255,255",
    path: "22,140,70", barUp: "96,178,132", barDn: "214,112,136",
  },
};

export const rgba = (c: string, a = 1) => `rgba(${c},${a})`;
export const MONO = '"JetBrains Mono", ui-monospace, monospace';
export const SANS = 'Inter, system-ui, sans-serif';
export const COND = '"Barlow Condensed", "Arial Narrow", sans-serif';
