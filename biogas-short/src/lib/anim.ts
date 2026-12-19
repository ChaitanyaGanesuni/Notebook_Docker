import { Easing, interpolate, spring } from "remotion";
import { CUES, CueId, FPS, SCENES, SceneId } from "../data/timeline";

export const cue = (id: CueId): number => CUES[id];
export const sceneStart = (id: SceneId) => SCENES.find((s) => s.id === id)!.startFrame;
export const sceneEnd = (id: SceneId) => SCENES.find((s) => s.id === id)!.endFrame;

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/** Bouncy 0→1 spring that starts at an absolute frame. */
export const springAt = (frame: number, at: number, cfg: { damping?: number; stiffness?: number; mass?: number } = {}) =>
  spring({ frame: frame - at, fps: FPS, config: { damping: cfg.damping ?? 11, stiffness: cfg.stiffness ?? 170, mass: cfg.mass ?? 0.7 } });

/** Bouncy pop keyed to a spoken-word cue. */
export const pop = (frame: number, id: CueId, delay = 0) => springAt(frame, CUES[id] + delay);

/** Smooth 0→1 ramp from an absolute frame. */
export const ramp = (frame: number, start: number, dur: number, ease: (t: number) => number = Easing.inOut(Easing.cubic)) =>
  interpolate(frame, [start, start + dur], [0, 1], { ...clamp, easing: ease });

/** Smooth 0→1 ramp starting at a cue. */
export const rampCue = (frame: number, id: CueId, dur: number, delay = 0) => ramp(frame, CUES[id] + delay, dur);

/** 1 while frame < end, fading to 0 over `fade` frames after `end`. */
export const fadeAfter = (frame: number, end: number, fade = 8) => 1 - ramp(frame, end, fade, Easing.in(Easing.quad));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const after = (frame: number, id: CueId) => frame >= CUES[id];
