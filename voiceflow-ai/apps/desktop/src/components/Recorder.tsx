import { Button, IconButton, VoiceLine, cx } from "@voiceflow/ui";
import { motion } from "framer-motion";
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

export function RecorderLine({ session, className }: { session: Session | null; className?: string }) {
  return <VoiceLine source={levels} active={session?.phase === "recording" || session?.phase === "paused"} paused={session?.phase === "paused"} className={cx("block w-full", className)} />;
}

/** The floating microphone control used by Dictate, Documents and Meetings. */
export function RecorderControls({ session, onStart, disabled, idleLabel = "Start dictating" }: { session: Session | null; onStart: () => void; disabled?: boolean; idleLabel?: string }) {
  const elapsed = useElapsed(session);
  const say = useApp((s) => s.say);
  const phase = session?.phase ?? "idle";
  const live = phase === "recording" || phase === "paused";

  if (phase === "processing") {
    return (
      <Pill>
        <span className="px-4 text-sm font-semibold" role="status">
          {stageText(session!)}…
        </span>
        <Button kind="plain" onClick={() => void attempt(api.cancel)}>
          Cancel
        </Button>
      </Pill>
    );
  }
  if (live) {
    return (
      <Pill>
        <IconButton label="Discard recording" onClick={() => void attempt(api.cancel).then(() => say("Recording discarded"))} className="rounded-full">
          <X size={18} />
        </IconButton>
        <IconButton label={phase === "paused" ? "Resume" : "Pause"} onClick={() => void attempt(phase === "paused" ? api.resume : api.pause)} className="rounded-full">
          {phase === "paused" ? <Play size={18} /> : <Pause size={18} />}
        </IconButton>
        <span className="min-w-14 text-center font-semibold tabular-nums" aria-label="Recording time">
          {clock(elapsed)}
        </span>
        <motion.button
          layoutId="mic"
          type="button"
          onClick={() => void attempt(api.stop)}
          className="inline-flex h-12 items-center gap-2 rounded-full bg-voice px-5 font-semibold text-voice-ink"
        >
          <Square size={15} fill="currentColor" /> Stop
        </motion.button>
      </Pill>
    );
  }
  return (
    <motion.button
      layoutId="mic"
      type="button"
      disabled={disabled}
      onClick={onStart}
      className="inline-flex h-14 items-center gap-2.5 rounded-full bg-accent px-7 text-base font-semibold text-accent-ink shadow-sheet transition hover:brightness-110 disabled:opacity-50"
    >
      <Mic size={20} /> {idleLabel}
    </motion.button>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="inline-flex items-center gap-1.5 rounded-full border border-rule bg-raised p-1.5 shadow-sheet">
      {children}
    </motion.div>
  );
}
