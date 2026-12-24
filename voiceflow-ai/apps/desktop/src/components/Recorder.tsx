import { Button, IconButton, Scene, cx, type RidgeMode } from "@voiceflow/ui";
import { AnimatePresence, motion } from "framer-motion";
import { Mic, Pause, Play, Square, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api, levels, type Session } from "../api";
import { clock } from "../format";
import { attempt, useApp } from "../store";

/** The recording time. Rust sends a snapshot on each change; the seconds between are counted here. */
export function useElapsed(s: Session | null): number {
  const [now, setNow] = useState(0);
  const [base, setBase] = useState(0);
  const running = s?.phase === "recording";
  useEffect(() => {
    setBase(performance.now());
    setNow(performance.now());
    if (!running) return;
    const t = setInterval(() => setNow(performance.now()), 200);
    return () => clearInterval(t);
  }, [running, s?.take, s?.elapsed_ms]);
  return (s?.elapsed_ms ?? 0) + (running ? Math.max(0, now - base) : 0);
}

export function stageText(s: Session): string {
  if (s.stage === "transforming") return "Writing";
  if (s.stage === "inserting") return "Inserting";
  return s.progress > 0 && s.progress < 1 ? `Transcribing ${Math.round(s.progress * 100)}%` : "Transcribing";
}

export const sceneMode = (s: Session | null): RidgeMode => (s?.phase === "recording" ? "live" : s?.phase === "paused" ? "paused" : s?.phase === "processing" ? "working" : "idle");

/** A strip of the landscape that follows a recording. */
export function RecorderStrip({ session, className, scale = 0.4 }: { session: Session | null; className?: string; scale?: number }) {
  return <Scene source={levels} mode={sceneMode(session)} horizon={0.82} scale={scale} className={cx("rounded-2xl", className)} />;
}

const pop = { initial: { opacity: 0, scale: 0.86 }, animate: { opacity: 1, scale: 1 }, exit: { opacity: 0, scale: 0.86 } };

/** The floating microphone control used by Documents and Meetings. */
export function RecorderControls({ session, onStart, disabled, idleLabel, strip = true }: { session: Session | null; onStart: () => void; disabled?: boolean; idleLabel: string; /** Off where the page already shows the landscape. */ strip?: boolean }) {
  const elapsed = useElapsed(session);
  const say = useApp((s) => s.say);
  const phase = session?.phase ?? "idle";
  const live = phase === "recording" || phase === "paused";
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      {phase === "processing" ? (
        <motion.div key="work" {...pop} className="inline-flex items-center gap-1 rounded-full bg-raised p-1.5 shadow-lift">
          {strip && <RecorderStrip session={session} className="h-11 w-24 !rounded-full" scale={0.22} />}
          <span className="px-3 text-sm font-semibold tabular-nums" role="status">
            {stageText(session!)}…
          </span>
          <Button kind="plain" onClick={() => void attempt(api.cancel)}>
            Cancel
          </Button>
        </motion.div>
      ) : live ? (
        <motion.div key="live" {...pop} className="inline-flex items-center gap-1 rounded-full bg-raised p-1.5 shadow-lift">
          <motion.button layoutId="mic" type="button" onClick={() => void attempt(api.stop)} className="inline-flex h-11 items-center gap-2 rounded-full bg-voice px-5 font-semibold text-voice-ink">
            <Square size={14} fill="currentColor" /> Stop
          </motion.button>
          {strip && <RecorderStrip session={session} className="mx-1 h-11 w-36 !rounded-full" scale={0.22} />}
          <span className="min-w-12 text-center font-semibold tabular-nums" aria-label="Recording time">
            {clock(elapsed)}
          </span>
          <IconButton label={phase === "paused" ? "Resume" : "Pause"} onClick={() => void attempt(phase === "paused" ? api.resume : api.pause)}>
            {phase === "paused" ? <Play size={18} /> : <Pause size={18} />}
          </IconButton>
          <IconButton label="Discard recording" onClick={() => void attempt(api.cancel).then(() => say("Recording discarded"))}>
            <X size={18} />
          </IconButton>
        </motion.div>
      ) : (
        <motion.button
          key="idle"
          {...pop}
          layoutId="mic"
          type="button"
          disabled={disabled}
          onClick={onStart}
          whileHover={disabled ? undefined : { scale: 1.03 }}
          whileTap={disabled ? undefined : { scale: 0.96 }}
          className="inline-flex h-14 items-center gap-3 rounded-full bg-accent pr-7 pl-2 text-base font-semibold text-accent-ink shadow-lift transition-[background,color,box-shadow] duration-300 disabled:bg-ink/10 disabled:text-soft disabled:shadow-none"
        >
          <span className={cx("sun size-10 transition-[filter,opacity] duration-300", disabled && "opacity-55 grayscale")}>
            <Mic size={20} />
          </span>
          {idleLabel}
        </motion.button>
      )}
    </AnimatePresence>
  );
}
