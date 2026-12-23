"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CHAIRMAN_ID } from "@/agents/types";
import type { CouncilEvent } from "@/database/records";
import { VOTE_LABELS, type AgentProfile, type CouncilMember, type Source, type Stage as StageName, type Vote } from "@/lib/types";
import { Stage } from "../stage";
import { Button } from "../ui";
import { OutcomeBadge } from "../votes";
import { Stepper } from "./stepper";

interface Line {
  agentId: string;
  stage: StageName;
  text: string;
  /** What the speaker is doing, for example "pushes back on Atlas". */
  note: string;
  target: string | null;
  vote?: Vote;
}

const SPEEDS = [1, 1.5, 2];
/** Comfortable reading pace for captions, in words a minute at normal speed. */
const WORDS_PER_MINUTE = 190;

export function toLines(events: CouncilEvent[], name: (id: string) => string): Line[] {
  const askedBy = new Map(events.flatMap((e) => (e.type === "debate_turn" ? e.payload.objections.map((o) => [o.id, e.agentId!] as const) : [])));
  return events.flatMap((e): Line[] => {
    const line = (note: string, text: string, extra: Partial<Line> = {}): Line[] => [{ agentId: e.agentId ?? CHAIRMAN_ID, stage: e.stage, text, note, target: null, ...extra }];
    switch (e.type) {
      case "brief":
        return line("opens the meeting", e.payload.statement);
      case "analysis":
        return line("gives an opening position", e.payload.statement);
      case "fault_lines":
        return line("names the fault lines", e.payload.statement);
      case "debate_turn": {
        const target = e.payload.objections[0]?.target_agent_id ?? null;
        const answers = askedBy.get(e.payload.responses[0]?.objection_id ?? "") ?? null;
        if (target) return line(`pushes back on ${name(target)}`, e.payload.statement, { target });
        return line(answers ? `answers ${name(answers)}` : "speaks", e.payload.statement, { target: answers });
      }
      case "alternatives":
        return line("puts the options to the vote", e.payload.statement);
      case "ballot":
        return line(`votes: ${VOTE_LABELS[e.payload.cast.vote].toLowerCase()}`, e.payload.ballot.statement, { vote: e.payload.cast.vote });
      case "verdict":
        return line("gives the verdict", e.payload.verdict.statement);
      default:
        return [];
    }
  });
}

const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;
const never = () => () => {};

/** Plays a finished meeting back on a full screen, with the words the experts actually said. */
export function Presenter({ events, agents, council, onClose }: { events: CouncilEvent[]; agents: Map<string, AgentProfile>; sources: Source[]; council: CouncilMember[]; onClose: () => void }) {
  const lines = useMemo(() => toLines(events, (id) => agents.get(id)?.name ?? id), [events, agents]);
  const verdict = useMemo(() => events.find((e) => e.type === "verdict"), [events]);
  const [index, setIndex] = useState(0);
  const [shown, setShown] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [voice, setVoice] = useState(false);
  const speechAvailable = useSyncExternalStore(never, canSpeak, () => false);
  const dialog = useRef<HTMLDialogElement>(null);

  const line = index < lines.length ? lines[index] : null;
  const words = useMemo(() => line?.text.split(/\s+/) ?? [], [line]);
  const spoken = shown >= words.length;

  const go = useCallback((to: number) => {
    setIndex(Math.max(0, Math.min(lines.length, to)));
    setShown(0);
  }, [lines.length]);

  useEffect(() => {
    dialog.current?.showModal();
    // Keeps the phone awake while the meeting plays, where the browser allows it.
    let lock: WakeLockSentinel | null = null;
    navigator.wakeLock?.request("screen").then((l) => (lock = l)).catch(() => {});
    return () => {
      void lock?.release();
      if (canSpeak()) window.speechSynthesis.cancel();
    };
  }, []);

  // Reveals one word at a time, then waits long enough to finish reading.
  useEffect(() => {
    if (!playing || !line || voice) return;
    const step = 60_000 / (WORDS_PER_MINUTE * speed);
    const wait = spoken ? 1400 / speed + Math.min(words.length * 25, 1200) / speed : step;
    const timer = setTimeout(() => (spoken ? go(index + 1) : setShown((n) => n + 1)), wait);
    return () => clearTimeout(timer);
  }, [playing, line, voice, spoken, shown, speed, index, go, words.length]);

  // With read-aloud on, the voice sets the pace.
  useEffect(() => {
    if (!voice || !playing || !line) return;
    const speech = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(line.text);
    utterance.rate = speed;
    const seat = [...agents.keys()].indexOf(line.agentId);
    utterance.pitch = 0.8 + (Math.max(0, seat) % 5) * 0.12;
    utterance.onboundary = (e) => {
      if (e.name === "word" || e.name === undefined) setShown(line.text.slice(0, e.charIndex + 1).split(/\s+/).length);
    };
    let ended = false;
    utterance.onend = () => {
      if (!ended) go(index + 1);
    };
    utterance.onerror = (e) => {
      // Being cut off by "next" or "pause" is normal. Anything else falls back to captions.
      if (!ended && e.error !== "interrupted" && e.error !== "canceled") setVoice(false);
    };
    speech.cancel();
    speech.speak(utterance);
    return () => {
      ended = true;
      speech.cancel();
    };
  }, [voice, playing, line, speed, index, agents, go]);

  const votes = useMemo(() => new Map(lines.slice(0, index + (spoken ? 1 : 0)).flatMap((l) => (l.vote ? [[l.agentId, l.vote] as const] : []))), [lines, index, spoken]);
  const seats = [CHAIRMAN_ID, ...council.map((m) => m.agentId)].flatMap((id) => {
    const agent = agents.get(id);
    return agent ? [{ agent, vote: votes.get(id) }] : [];
  });
  const visible = voice && shown === 0 ? words : words.slice(0, shown);

  return (
    <dialog
      ref={dialog}
      aria-label="Meeting playback"
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") go(index + 1);
        if (e.key === "ArrowLeft") go(index - 1);
      }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-night p-0 text-ink"
    >
      <div className="flex h-full flex-col px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-8">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1 sm:flex sm:justify-center">
            <Stepper stage={line?.stage ?? "verdict"} done={!line} />
          </div>
          <Button variant="quiet" className="px-3" onClick={() => dialog.current?.close()}>
            Close
          </Button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col justify-center gap-10 overflow-y-auto py-4">
          <Stage large seats={seats} speaking={line ? [line.agentId] : [CHAIRMAN_ID]} target={line?.target} />
          <div className="mx-auto min-h-56 w-full max-w-4xl text-center">
            <AnimatePresence mode="wait">
              {line ? (
                <motion.div key={index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
                  <p className="kicker mb-2">
                    <span className="text-gold">{agents.get(line.agentId)?.name}</span> {line.note}
                  </p>
                  <p className="font-serif text-[1.45rem] leading-[1.4] text-pretty sm:text-[2.2rem]" aria-label={line.text}>
                    {visible.map((word, i) => (
                      <span key={i} className="word" aria-hidden="true">
                        {word}{" "}
                      </span>
                    ))}
                  </p>
                </motion.div>
              ) : (
                verdict?.type === "verdict" && (
                  <motion.div key="end" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
                    <p className="mb-4 font-semibold text-gold">The council&apos;s verdict</p>
                    <OutcomeBadge outcome={verdict.payload.verdict.outcome} large />
                    <p className="mt-5 font-serif text-[1.7rem] leading-[1.25] text-balance sm:text-[2.8rem]">{verdict.payload.verdict.headline}</p>
                  </motion.div>
                )
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-center gap-2">
          <Button onClick={() => go(index - 1)} disabled={index === 0}>
            Back
          </Button>
          {line ? (
            <Button variant="primary" className="min-w-24" onClick={() => setPlaying(!playing)}>
              {playing ? "Pause" : "Play"}
            </Button>
          ) : (
            <Button variant="primary" className="min-w-24" onClick={() => go(0)}>
              Play again
            </Button>
          )}
          <Button onClick={() => (spoken || voice ? go(index + 1) : setShown(words.length))} disabled={!line}>
            Next
          </Button>
          <Button variant="quiet" onClick={() => setSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length])} aria-label={`Speed ${speed} times. Change speed`}>
            {speed}×
          </Button>
          {speechAvailable && (
            <Button variant="quiet" aria-pressed={voice} onClick={() => setVoice(!voice)}>
              {voice ? "Voice on" : "Voice off"}
            </Button>
          )}
          <span className="w-full text-center text-sm tabular-nums text-faint">{line ? `${index + 1} of ${lines.length}` : "End of the meeting"}</span>
        </div>
      </div>
    </dialog>
  );
}
