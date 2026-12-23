import { useId } from "react";

/** Outline of the head and hair for each expert. All drawn in a 100 × 112 box. */
const HAIR: Record<string, string> = {
  crop: "M31 41C28 19 40 12 51 12c13 0 21 9 18 29-2-9-6-14-18-14-11 0-17 5-20 14Z",
  bob: "M28 56C22 26 35 10 51 10c17 0 27 16 21 46l-8 3c4-14 2-28-13-30-14 1-18 15-14 30Z",
  long: "M25 78C19 34 32 9 51 9c20 0 32 25 25 69l-12-7c6-20 2-41-13-42-15 1-20 22-13 42Z",
  bun: "M41 11a10 9 0 1 1 20 0 10 9 0 0 1-3 6c9 3 14 12 11 25-2-9-7-15-18-15S34 33 32 42c-3-13 2-22 12-25a10 9 0 0 1-3-6Z",
  beard: "M33 43c0 19 8 27 17 27s17-8 17-27c-4 9-8 11-17 11s-13-2-17-11ZM32 38c-1-17 8-24 19-24s18 7 17 24c-3-8-8-11-18-11s-15 3-18 11Z",
  curls: "M30 45c-7-3-7-11-2-15-3-8 3-14 9-14 3-7 13-9 18-5 7-3 15 2 15 9 6 3 6 11 1 14 2 5-1 9-4 11-1-12-6-17-16-17s-17 5-21 17Z",
  turban: "M28 37C22 15 40 5 53 7c16 1 25 14 19 30-5-6-13-9-22-9s-17 3-22 9ZM33 44c0 18 8 26 17 26s17-8 17-26c-4 8-9 11-17 11s-13-3-17-11Z",
  sweep: "M31 40C25 16 43 8 56 11c13 2 18 13 13 28-3-7-7-10-12-12-8 5-19 5-26 13Z",
  scarf: "M23 84C16 32 32 7 51 7s34 25 27 77c-8-6-10-10-10-17 6-19 1-39-18-39S27 48 33 67c0 7-2 11-10 17Z",
  locks: "M27 66c-5-6-2-12-3-18-3-20 8-38 27-38s31 17 27 38c-1 6 2 12-3 18l-8-3c5-17 0-35-16-35S30 46 35 63Z",
};

const LOOKS: Record<string, { hair: keyof typeof HAIR; glasses?: boolean; collar?: "suit" | "round" | "high" }> = {
  chairman: { hair: "sweep", collar: "suit" },
  strategist: { hair: "crop", collar: "high" },
  financial_analyst: { hair: "bob", glasses: true, collar: "suit" },
  technical_architect: { hair: "beard", glasses: true, collar: "round" },
  market_researcher: { hair: "curls", collar: "round" },
  risk_analyst: { hair: "turban", collar: "suit" },
  customer_advocate: { hair: "scarf", collar: "round" },
  execution_specialist: { hair: "bun", collar: "high" },
  innovation_expert: { hair: "locks", collar: "round" },
  devils_advocate: { hair: "long", collar: "suit" },
};
const SPARE = Object.values(LOOKS);

function lookFor(agentId: string) {
  if (LOOKS[agentId]) return LOOKS[agentId];
  let hash = 0;
  for (const char of agentId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return SPARE[hash % SPARE.length];
}

/**
 * A backlit figure in place of a face. The experts are AI models, so they are
 * drawn as presences at the table and never as real people.
 */
export function Avatar({ agentId, lit = false, chair = false, className = "" }: { agentId: string; lit?: boolean; chair?: boolean; className?: string }) {
  const id = useId();
  const look = lookFor(agentId);
  const warm = lit || chair;
  const key = warm ? "#e8c07a" : "#6fb7c9";
  return (
    <svg viewBox="0 0 100 112" className={className} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${id}g`} cx="50%" cy="45%" r="47%">
          <stop offset="0%" stopColor={key} stopOpacity={lit ? 0.7 : 0.4} />
          <stop offset="100%" stopColor={key} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={lit ? "#5a4830" : "#3a4e6e"} />
          <stop offset="100%" stopColor="#0c121d" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="0" y1="0" x2="1" y2="0.25">
          <stop offset="0%" stopColor={key} stopOpacity={lit ? 1 : 0.95} />
          <stop offset="42%" stopColor={key} stopOpacity="0.16" />
          <stop offset="70%" stopColor={key} stopOpacity="0.12" />
          <stop offset="100%" stopColor={key} stopOpacity={lit ? 0.9 : 0.7} />
        </linearGradient>
      </defs>
      <rect width="100" height="112" fill={`url(#${id}g)`} />
      <g stroke={`url(#${id}r)`} strokeWidth="1.5" strokeLinejoin="round" fill={`url(#${id}b)`}>
        <path d="M5 112c1-22 14-30 34-35l3-17h16l3 17c20 5 33 13 34 35Z" />
        {look.collar === "suit" && <path d="M39 77l11 16 11-16M50 93l-5 19M50 93l5 19" fill="none" />}
        {look.collar === "round" && <path d="M38 78c5 9 19 9 24 0" fill="none" />}
        {look.collar === "high" && <path d="M40 70c4 6 16 6 20 0l3 10c-7 7-19 7-26 0Z" />}
        <ellipse cx="50" cy="43" rx="17" ry="22" />
        <path d={HAIR[look.hair]} fill={lit ? "#231b11" : "#141f31"} />
        {look.glasses && <path d="M36 43h11m6 0h11M36 43a5.5 4.5 0 1 0 11 0 5.5 4.5 0 1 0-11 0Zm17 0a5.5 4.5 0 1 0 11 0 5.5 4.5 0 1 0-11 0ZM47 42q3-2 6 0" fill="none" strokeOpacity="0.9" />}
      </g>
    </svg>
  );
}
