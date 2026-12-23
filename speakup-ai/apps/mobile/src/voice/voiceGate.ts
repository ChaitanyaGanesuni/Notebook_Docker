export interface GateReading {
  voiced: boolean;
  /** How long it has been quiet since the last voice; 0 before anything was said. */
  silentMs: number;
}

const MARGIN_DB = 10;
const NEVER_BELOW_DB = -48;
/** Two readings in a row, so a tap on the phone does not count as speech. */
const READINGS_NEEDED = 2;

/**
 * Live guess at whether someone is speaking, from loudness alone. It drives the countdown and automatic sending.
 * Scores never use it: those come from the recording, which the server analyses properly.
 */
export function createVoiceGate() {
  let floor = -55;
  let last = 0;
  let loud = 0;
  let voicedAt: number | null = null;
  return (db: number, now: number): GateReading => {
    const elapsed = last ? Math.max(0, now - last) : 0;
    last = now;
    // The floor drops at once and climbs slowly, so it settles on the room rather than on the voice.
    floor = db < floor ? Math.max(db, -80) : floor + Math.min(db - floor, (elapsed / 1000) * 2);
    loud = db > Math.max(floor + MARGIN_DB, NEVER_BELOW_DB) ? loud + 1 : 0;
    const voiced = loud >= READINGS_NEEDED;
    if (voiced) voicedAt = now;
    return { voiced, silentMs: voicedAt === null ? 0 : now - voicedAt };
  };
}

/** Loudness as 0..1 for drawing. */
export const loudness = (db: number): number => Math.max(0, Math.min(1, (db + 52) / 40));
