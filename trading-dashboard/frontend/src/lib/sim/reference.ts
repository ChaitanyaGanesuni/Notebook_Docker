/**
 * Calibration of the simulated NSE session to the one shown in the reference video.
 * Figures were read off the recording, so the simulated board lands on the same ranking.
 */
export interface RefTarget {
  pct: number;
  ltp?: number;
  /** Target composite score. The sign is the side of the board. */
  raw: number;
  oi: number;
  /** Net signed volume, when it was legible. */
  delta?: number;
  /** Intraday shape as [progress 0..1, % change] knots. */
  path?: [number, number][];
}

export const REFERENCE: Record<string, RefTarget> = {
  SWIGGY: { pct: 12.34, ltp: 216.59, raw: 0.955, oi: 13.4, delta: 616000, path: [[0, 0.9], [0.07, 1.4], [0.17, 2.6], [0.26, 5.4], [0.3, 7.2], [0.4, 8.8], [0.55, 9.8], [0.68, 10.4], [0.74, 11.6], [0.85, 11.8], [0.94, 12.6], [1, 12.34]] },
  TMPV: { pct: 3.78, ltp: 267.75, raw: 0.935, oi: 14.5, delta: 130000, path: [[0, 0.1], [0.12, 0.5], [0.22, 1.5], [0.33, 2.1], [0.46, 1.8], [0.6, 1.9], [0.66, 3.2], [0.74, 3.0], [0.86, 4.2], [0.94, 3.6], [1, 3.78]] },
  BSE: { pct: 1.49, ltp: 4099.0, raw: 0.9, oi: 6.3, delta: 80500, path: [[0, -0.8], [0.1, -0.4], [0.3, -0.35], [0.5, -0.5], [0.62, -0.1], [0.74, 0.8], [0.84, 1.5], [0.92, 1.3], [1, 1.49]] },
  FORCEMOT: { pct: -0.1, ltp: 24190, raw: 0.74, oi: 7.8, path: [[0, -0.3], [0.2, -1.5], [0.45, -1.9], [0.7, -1.1], [0.88, -0.3], [1, -0.1]] },
  JUBLFOOD: { pct: 2.46, ltp: 415.0, raw: 0.725, oi: 4.6 },
  JSWENERGY: { pct: 1.9, ltp: 487.4, raw: 0.71, oi: -4.1 },
  NTPC: { pct: 2.1, ltp: 320.15, raw: 0.695, oi: -2.7 },
  PERSISTENT: { pct: -0.68, raw: 0.66, oi: 8.2 },
  KALYANKJIL: { pct: -3.93, raw: 0.59, oi: 11.6, path: [[0, -4.6], [0.1, -6.2], [0.35, -6.9], [0.6, -6.1], [0.85, -4.4], [1, -3.93]] },
  CIPLA: { pct: 1.17, raw: 0.575, oi: 3.1 },
  CROMPTON: { pct: 2.12, raw: 0.56, oi: 2.2 },
  COALINDIA: { pct: 1.04, raw: 0.545, oi: 1.8 },
  AUROPHARMA: { pct: 2.21, raw: 0.53, oi: 1.2 },
  INOXWIND: { pct: -0.06, raw: 0.515, oi: 5.2 },
  SOLARINDS: { pct: -0.35, raw: 0.5, oi: 4.4 },
  BIOCON: { pct: 1.62, raw: 0.485, oi: 0.8 },
  SAGILITY: { pct: -0.25, raw: 0.47, oi: 3.6 },
  COFORGE: { pct: 0.79, raw: 0.455, oi: 1.4 },
  TATAELXSI: { pct: -1.66, raw: 0.44, oi: 6.9 },
  APOLLOHOSP: { pct: 0.64, raw: 0.425, oi: 0.9 },

  PATANJALI: { pct: -2.07, ltp: 386.4, raw: -0.94, oi: 9.1, delta: -33600, path: [[0, -0.2], [0.05, 0.4], [0.16, 0.1], [0.36, 0], [0.42, -0.6], [0.5, -0.8], [0.58, -1.2], [0.66, -1.5], [0.74, -2.6], [0.82, -3.6], [0.88, -4.7], [0.93, -3.4], [1, -2.07]] },
  UJJIVANSFB: { pct: -0.82, ltp: 51.79, raw: -0.915, oi: 5.5, delta: -15900, path: [[0, 0.7], [0.15, 0.5], [0.35, 0.4], [0.5, 0.1], [0.65, -0.3], [0.8, -0.7], [0.9, -0.9], [1, -0.82]] },
  PIIND: { pct: -6.86, ltp: 1481.8, raw: -0.8, oi: 14.1, delta: -164000, path: [[0, -2.0], [0.08, -3.2], [0.2, -4.0], [0.4, -4.2], [0.55, -5.2], [0.7, -5.6], [0.85, -6.4], [1, -6.86]] },
  CDSL: { pct: -3.79, ltp: 1379.6, raw: -0.76, oi: 6.2 },
  CANBK: { pct: -1.47, ltp: 133.81, raw: -0.74, oi: 4.9 },
  PNB: { pct: -1.49, raw: -0.72, oi: 4.2 },
  GAIL: { pct: -0.88, raw: -0.7, oi: 5.6 },
  AUBANK: { pct: 0.53, raw: -0.6, oi: 7.4, path: [[0, 1.3], [0.2, 2.2], [0.5, 2.3], [0.8, 1.2], [1, 0.53]] },
  FEDERALBNK: { pct: -2.54, raw: -0.585, oi: 2.4 },
  PETRONET: { pct: -1.64, raw: -0.57, oi: 1.9 },
  INDIANB: { pct: -0.79, raw: -0.555, oi: 2.2 },
  MAHABANK: { pct: -1.18, raw: -0.54, oi: 1.6 },
  PIDILITIND: { pct: -0.53, raw: -0.525, oi: 1.9 },
  UNIONBANK: { pct: -1.55, raw: -0.51, oi: 1.1 },
  BANKINDIA: { pct: -0.72, raw: -0.495, oi: 1.5 },
  IOC: { pct: 0.71, raw: -0.48, oi: 6.4 },
  BANDHANBNK: { pct: -0.33, raw: -0.465, oi: 1.9 },
  MAXHEALTH: { pct: 0.74, raw: -0.45, oi: 6.1 },
  PREMIERENE: { pct: -2.67, raw: -0.435, oi: 0.6 },
  PRESTIGE: { pct: -2.6, raw: -0.42, oi: 0.4 },
};

/** Sector averages legible in the reference's left rail. */
export const REFERENCE_SECTORS: Record<string, number> = {
  "NEW-AGE": 1.76, AUTO: 0.5, PHARMA: 0.46, "OIL & GAS": -0.02, BANK: -0.04, DEFENCE: -0.1, CONSUMER: -0.23, CEMENT: -0.34,
  INSURANCE: -0.36, POWER: -0.37, FMCG: -0.4, NBFC: -0.48, REALTY: -0.53, LOGISTICS: -0.57, TELECOM: -0.58, OTHERS: -0.73,
  "CAP MKTS": -0.83, METAL: -0.93, IT: -1.0, "PSU BANK": -1.05, "CAP GOODS": -1.2, CHEM: -2.62,
};

export const REFERENCE_BULLS = 114;
