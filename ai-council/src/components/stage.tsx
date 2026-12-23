"use client";

import { motion } from "framer-motion";
import type { AgentProfile, Vote } from "@/lib/types";
import { CHAIRMAN_ID } from "@/agents/types";
import { Avatar } from "./avatar";
import { VoteChip } from "./votes";

export interface Seat {
  agent: AgentProfile;
  vote?: Vote;
  absent?: boolean;
}

interface Props {
  seats: Seat[];
  /** Members speaking right now. */
  speaking: string[];
  /** Who the speaker is addressing, drawn as an arc across the table. */
  target?: string | null;
  focus?: string | null;
  onSelect?: (agentId: string) => void;
  large?: boolean;
}

/**
 * The boardroom. The Chairman sits at the head, the members along the curve
 * of the table. Light falls on whoever is speaking.
 */
export function Stage({ seats, speaking, target, focus, onSelect, large = false }: Props) {
  const chairman = seats.find((s) => s.agent.id === CHAIRMAN_ID);
  const members = seats.filter((s) => s.agent.id !== CHAIRMAN_ID);
  const count = Math.max(members.length, 1);
  const x = (i: number) => ((i + 0.5) / count) * 100;
  // Seats at the ends sit further forward, which gives the table its curve.
  const drop = (i: number) => (Math.abs((i + 0.5) / count - 0.5) * 2) ** 2 * 26;
  const indexOf = (id: string) => members.findIndex((m) => m.agent.id === id);

  const from = speaking.length === 1 ? indexOf(speaking[0]) : -1;
  const to = target ? indexOf(target) : -1;

  return (
    <div className={`relative mx-auto w-full ${large ? "max-w-5xl" : "max-w-2xl"}`}>
      {chairman && (
        <div className="flex justify-center">
          <Figure seat={chairman} lit={speaking.includes(CHAIRMAN_ID)} dim={speaking.length > 0 && !speaking.includes(CHAIRMAN_ID)} focused={focus === CHAIRMAN_ID} onSelect={onSelect} size={large ? "w-24 sm:w-36" : "w-19 sm:w-24"} chair />
        </div>
      )}
      <div className={`relative ${large ? "sm:-mt-4" : ""}`}>
        {from >= 0 && to >= 0 && from !== to && (
          <svg className="pointer-events-none absolute inset-x-0 -top-6 h-14 w-full" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
            <path className="arc" d={`M${x(from)} 19 Q${(x(from) + x(to)) / 2} ${-6} ${x(to)} 19`} fill="none" stroke="var(--color-cyan)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          </svg>
        )}
        <div className="flex">
          {members.map((seat, i) => (
            <div key={seat.agent.id} className="flex min-w-0 flex-1 justify-center" style={{ paddingTop: drop(i) }}>
              <Figure seat={seat} lit={speaking.includes(seat.agent.id)} dim={speaking.length > 0 && !speaking.includes(seat.agent.id) && seat.agent.id !== target} focused={focus === seat.agent.id} onSelect={onSelect} size={large ? "w-full max-w-36" : "w-full max-w-24"} />
            </div>
          ))}
        </div>
        <svg className="pointer-events-none absolute inset-x-0 -bottom-3 h-10 w-full" viewBox="0 0 100 20" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 14 Q50 -6 100 14" fill="none" stroke="#c9975b" strokeOpacity="0.55" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    </div>
  );
}

function Figure({ seat, lit, dim, focused, onSelect, size, chair = false }: { seat: Seat; lit: boolean; dim: boolean; focused: boolean; onSelect?: (id: string) => void; size: string; chair?: boolean }) {
  const { agent, vote, absent } = seat;
  const body = (
    <>
      <motion.div initial={false} animate={{ opacity: absent ? 0.25 : dim ? 0.55 : 1, scale: lit ? 1.06 : 1 }} transition={{ duration: 0.45, ease: "easeOut" }} className="origin-bottom">
        <Avatar agentId={agent.id} lit={lit} chair={chair} className="block w-full" />
      </motion.div>
      <div className="relative z-10 -mt-3 flex flex-col items-center gap-0.5">
        <span className={`rounded-md border px-1 text-[0.68rem] leading-5 font-semibold whitespace-nowrap transition-colors duration-300 sm:px-2 sm:text-[0.8rem] ${lit ? "border-gold bg-gold text-[#1a1408]" : focused ? "border-cyan bg-navy text-ink" : "border-line-strong bg-navy text-soft"}`}>{agent.name}</span>
        {vote && (
          <motion.span initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}>
            <VoteChip vote={vote} />
          </motion.span>
        )}
      </div>
    </>
  );
  const label = `${agent.name}, ${agent.role}${lit ? ", speaking" : ""}${absent ? ", absent" : ""}`;
  return onSelect ? (
    <button type="button" onClick={() => onSelect(agent.id)} aria-label={label} aria-pressed={focused} className={size}>
      {body}
    </button>
  ) : (
    <div role="img" aria-label={label} className={size}>
      {body}
    </div>
  );
}
