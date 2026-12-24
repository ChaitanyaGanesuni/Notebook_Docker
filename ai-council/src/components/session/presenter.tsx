"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { CHAIRMAN_ID } from "@/agents/types";
import type { CouncilEvent } from "@/database/records";
import { addressed } from "@/lib/addressed";
import { SIMULATION_NOTE } from "@/lib/simulation";
import type { AgentProfile, CouncilMember } from "@/lib/types";
import { whoStyle } from "../poster";
import { Caption, Floor, Seats } from "../scene";
import { Button } from "../ui";
import { calledName, toLines } from "./lines";
import { Stepper } from "./stepper";
import { VerdictHero } from "./verdict-hero";

const SPEEDS = [1, 1.5, 2];
/** Comfortable reading pace for captions, in words a minute at normal speed. */
const WORDS_PER_MINUTE = 190;

const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;
const never = () => () => {};

/** Plays a finished meeting back on a full screen, with the words the experts actually said. */
export function Presenter({ events, agents, council, onClose }: { events: CouncilEvent[]; agents: Map<string, AgentProfile>; council: CouncilMember[]; onClose: () => void }) {
  const lines = useMemo(() => toLines(events, (id) => calledName(agents, id)), [events, agents]);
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
  const speaker = line && agents.get(line.agentId);
  const target = line && (addressed(words.slice(0, shown).join(" "), seats.map((seat) => seat.agent), line.agentId) ?? line.target);
  const upNext = lines[index + 1];

  // Keeps the word being spoken in view when a statement is longer than the screen.
  const cursor = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // Newer browsers return a promise here, which must not reach React as a clean-up function.
    void cursor.current?.scrollIntoView({ block: "nearest" });
  }, [shown]);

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
      <div className="room flex h-full flex-col" style={speaker ? whoStyle(speaker.id) : undefined}>
        <div className="flex items-center gap-4 px-4 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2 sm:px-8">
          <div className="min-w-0 flex-1">
            <Stepper stage={line?.stage ?? "verdict"} done={!line} />
          </div>
          <Button variant="quiet" className="-mr-3 px-3" onClick={() => dialog.current?.close()}>
            Close
          </Button>
        </div>

        {line && speaker ? (
          <>
            <div className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-12 lg:px-8">
              <Floor speaker={speaker} target={target ? agents.get(target) : null} talking={playing && !spoken} className="h-[36dvh] shrink-0 lg:h-full" />
              <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-4 pb-2 lg:self-center lg:px-0">
                <Caption speaker={speaker} note={line.note}>
                  <p className={`font-serif leading-[1.42] text-pretty lg:text-[2.1rem] ${line.text.length > 380 ? "text-[1.15rem] sm:text-[1.5rem]" : "text-[1.35rem] sm:text-[1.8rem]"}`} aria-label={line.text}>
                    {words.map((word, i) => (
                      <span key={i} ref={i === shown ? cursor : undefined} aria-hidden="true" className={`transition-opacity duration-300 ${i < shown ? "" : "opacity-35"}`}>
                        {word}{" "}
                      </span>
                    ))}
                  </p>
                </Caption>
              </div>
            </div>
            <div className="px-4 py-3 sm:px-8">
              <Seats seats={seats} speaking={[line.agentId]} target={target} />
            </div>
          </>
        ) : (
          verdict?.type === "verdict" && (
            <div className="min-h-0 flex-1 overflow-y-auto">
              <VerdictHero verdict={verdict.payload.verdict} tally={verdict.payload.tally} agents={agents} />
            </div>
          )
        )}

        <div className="mx-auto flex w-full max-w-2xl flex-wrap items-center justify-center gap-2 px-4 pt-1 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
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
          <span className="w-full truncate text-center text-sm tabular-nums text-soft">
            {line ? `${index + 1} of ${lines.length}${upNext ? `. Next, ${calledName(agents, upNext.agentId)}` : ""}` : "End of the meeting"}
          </span>
          <span className="w-full text-center text-xs text-faint max-sm:line-clamp-1">{SIMULATION_NOTE}</span>
        </div>
      </div>
    </dialog>
  );
}
