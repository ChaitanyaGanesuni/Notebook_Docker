import type { CSSProperties, ReactNode } from "react";
import { shortName } from "@/lib/format";
import type { AgentProfile, Vote } from "@/lib/types";
import { Avatar } from "./avatar";
import { colorOf } from "./portrait";
import { Poster } from "./poster";
import { VoteChip } from "./votes";

export interface Seat {
  agent: AgentProfile;
  vote?: Vote;
  absent?: boolean;
}

/** Whoever has the floor, printed large. When they take someone on, that person is drawn in beside them. */
export function Floor({ speaker, target, talking, className = "" }: { speaker: AgentProfile; target?: AgentProfile | null; talking: boolean; className?: string }) {
  return (
    <div className={`relative flex overflow-hidden ${className}`}>
      <Poster key={speaker.id} agent={speaker} talking={talking} className="sheet-in h-full min-w-0 flex-[1.7]" />
      {target && target.id !== speaker.id && (
        <div className="relative h-full min-w-0 flex-1">
          <Poster key={target.id} agent={target} className="sheet-in h-full w-full" />
          <svg viewBox="0 0 40 40" className="absolute top-[66%] left-0 size-11 -translate-x-1/2 -translate-y-1/2 rounded-full bg-print" fill="none" stroke="var(--color-ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 20h16M21.5 13.5 28 20l-6.5 6.5" />
          </svg>
        </div>
      )}
    </div>
  );
}

/** Who is speaking and what they are doing, above their words. */
export function Caption({ speaker, note, children }: { speaker: AgentProfile; note: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-3">
        <span className="display block text-[1.75rem] sm:text-4xl" style={{ color: colorOf(speaker.id) }}>
          {speaker.name}
        </span>
        <span className="kicker block">{note}</span>
      </p>
      {children}
    </div>
  );
}

export interface Tile {
  agent: AgentProfile;
  text: string;
  state: "waiting" | "writing" | "done" | "absent";
  vote?: Vote;
}

const STATE = { waiting: "Reading the case", writing: "Speaking", done: "Finished", absent: "Absent" } as const;

/**
 * Several members working at once, each in a cell of their own. Nobody in the
 * room can see the next cell, and neither can the models behind them.
 */
export function Cells({ tiles, onSelect }: { tiles: Tile[]; onSelect: (agentId: string) => void }) {
  return (
    <ul className="grid lg:auto-cols-fr lg:grid-flow-col">
      {tiles.map(({ agent, text, state, vote }) => (
        <li key={agent.id} className="min-w-0 border-b-4 border-night last:border-b-0 lg:border-r-4 lg:border-b-0 lg:last:border-r-0">
          <button type="button" onClick={() => onSelect(agent.id)} aria-label={`${agent.name}, ${agent.role}. ${STATE[state]}. Show in full`} className="room flex h-28 w-full text-left lg:h-full lg:flex-col" style={{ "--who": colorOf(agent.id) } as CSSProperties}>
            <Poster agent={agent} talking={state === "writing" && text !== ""} className={`h-full w-28 shrink-0 transition-opacity duration-500 lg:h-60 lg:w-full ${state === "waiting" ? "opacity-55" : state === "absent" ? "opacity-20" : ""}`} />
            <span className="flex min-w-0 flex-1 flex-col gap-1 px-3 py-2 lg:h-64 lg:flex-none lg:p-4">
              <span className="flex min-h-5 items-center justify-between gap-2 text-[0.8rem] text-soft">
                <span className="truncate">{agent.role}</span>
                {vote && <VoteChip vote={vote} />}
              </span>
              {state === "done" ? (
                <span className="line-clamp-3 font-serif text-[1.02rem] leading-[1.35] lg:line-clamp-8 lg:text-[1.1rem]">{text}</span>
              ) : (
                // The newest words stay in view, so the text is held at its last line.
                <span className="flex min-h-0 flex-1 flex-col justify-end overflow-hidden [mask-image:linear-gradient(transparent,#000_1.6em)] font-serif text-[1.02rem] leading-[1.35] lg:text-[1.1rem]" dir="auto">
                  <span className={text ? "" : "self-start font-sans text-sm text-faint"}>
                    {text || STATE[state]}
                    {state !== "absent" && <span className="caret" />}
                  </span>
                </span>
              )}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Everyone at the table, with the votes as they come in. */
export function Seats({ seats, speaking, target, onSelect }: { seats: Seat[]; speaking: string[]; target?: string | null; onSelect?: (agentId: string) => void }) {
  return (
    <ul className="mx-auto flex max-w-3xl justify-center gap-1.5 sm:gap-3">
      {seats.map(({ agent, vote, absent }) => {
        const lit = speaking.includes(agent.id);
        const quiet = speaking.length > 0 && !lit && agent.id !== target;
        const body = (
          <>
            <span className={`block w-full rounded-md outline-offset-2 transition-[opacity,translate] duration-300 ${lit ? "-translate-y-1 outline-3" : ""} ${absent ? "opacity-20" : quiet ? "opacity-55" : ""}`} style={{ outlineColor: colorOf(agent.id) }}>
              <Avatar agentId={agent.id} className="block aspect-square w-full" />
            </span>
            <span className={`mt-1 block w-full truncate text-center text-[0.72rem] leading-4 sm:text-sm ${lit ? "font-semibold text-ink" : "text-soft"}`}>{shortName(agent.name)}</span>
            <span className="flex h-5 justify-center">{vote && <VoteChip vote={vote} className="max-sm:px-1 max-sm:text-[0.66rem]" />}</span>
          </>
        );
        const label = `${agent.name}, ${agent.role}${lit ? ", speaking" : ""}${absent ? ", absent" : ""}`;
        return (
          <li key={agent.id} className="max-w-16 min-w-0 flex-1 sm:max-w-20">
            {onSelect ? (
              <button type="button" aria-label={label} onClick={() => onSelect(agent.id)} className="block w-full">
                {body}
              </button>
            ) : (
              <div role="img" aria-label={label}>
                {body}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
