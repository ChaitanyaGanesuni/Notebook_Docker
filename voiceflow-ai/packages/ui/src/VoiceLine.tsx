import { useEffect, useRef } from "react";

/** The logo: speech settling into a written line. */
export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <path
        d="M2 17c1.6 0 1.7-7 3.4-7s1.9 14 3.8 14 2-20 4-20 2.1 18 4 18 1.9-9.5 3.6-9.5S22.4 17 24.2 17H30"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export interface LevelSource {
  /** Calls back with levels from 0 to 1. Returns an unsubscribe function. */
  subscribe(cb: (level: number) => void): () => void;
}

/**
 * A ruled line that carries the live waveform while `active`, and settles flat when it ends.
 * It draws only measured levels, so a flat line during recording means the microphone hears nothing.
 */
export function VoiceLine({ source, active, paused = false, className }: { source: LevelSource; active: boolean; paused?: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const live = useRef({ active, paused });
  live.current = { active, paused };
  const kick = useRef<() => void>(() => {});

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const STEP = 5;
    let levels: number[] = [];
    let frame = 0;
    let gain = 0;

    const draw = () => {
      frame = 0;
      const { clientWidth: w, clientHeight: h } = el;
      const dpr = window.devicePixelRatio || 1;
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr);
        el.height = Math.round(h * dpr);
      }
      const css = getComputedStyle(el);
      const { active, paused } = live.current;
      gain += ((active ? 1 : 0) - gain) * 0.12;
      if (!active && gain < 0.01) {
        gain = 0;
        levels = [];
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.lineWidth = active && !paused ? 2 : 1.5;
      ctx.lineJoin = "round";
      ctx.strokeStyle = css.getPropertyValue(active && !paused ? "--voice" : "--control");
      ctx.beginPath();
      const mid = h / 2;
      ctx.moveTo(0, mid);
      const count = Math.floor(w / STEP);
      for (let i = 0; i < count; i++) {
        // The newest level enters at the right edge and travels left.
        const level = levels[levels.length - count + i] ?? 0;
        const y = mid + (i % 2 ? -1 : 1) * level * gain * (mid - 2);
        ctx.quadraticCurveTo((i + 0.5) * STEP, y, (i + 1) * STEP, mid);
      }
      ctx.lineTo(w, mid);
      ctx.stroke();
      if (gain > 0 && !active) schedule();
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    kick.current = schedule;
    const off = source.subscribe((l) => {
      if (!live.current.active || live.current.paused) return;
      levels.push(l);
      if (levels.length > 1000) levels = levels.slice(-600);
      schedule();
    });
    const resize = new ResizeObserver(schedule);
    resize.observe(el);
    schedule();
    return () => {
      off();
      resize.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [source]);

  useEffect(() => kick.current(), [active, paused]);

  return <canvas ref={canvas} className={className} aria-hidden="true" />;
}
