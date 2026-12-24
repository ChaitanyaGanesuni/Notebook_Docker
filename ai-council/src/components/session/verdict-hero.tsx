import type { ReactNode } from "react";
import type { EventOf } from "@/database/records";
import { percent } from "@/lib/format";
import { OUTCOME_LABELS, type AgentProfile } from "@/lib/types";
import { Portrait } from "../portrait";
import { OUTCOME_FILL, VoteChip } from "../votes";
import { calledName } from "./lines";

type Payload = EventOf<"verdict">["payload"];

/** The decision, printed as large as it deserves, with the people who voted on it standing underneath. */
export function VerdictHero({ verdict, tally, agents, children }: { verdict: Payload["verdict"]; tally: Payload["tally"]; agents: Map<string, AgentProfile>; children?: ReactNode }) {
  const voters = tally.votes.filter((v) => agents.has(v.agentId));
  const columns = { gridTemplateColumns: `repeat(${voters.length}, minmax(0, 1fr))` };
  const halves = "mx-auto max-w-6xl px-4 lg:grid lg:grid-cols-2 lg:gap-10";
  return (
    <section aria-label="The council's verdict">
      <div className={`overflow-hidden text-print ${OUTCOME_FILL[verdict.outcome]}`}>
        <div className={`${halves} pt-6 sm:pt-10`}>
          <div className="lg:pb-10">
            <p className="display text-[clamp(4rem,19vw,8rem)] leading-[0.82]">{OUTCOME_LABELS[verdict.outcome]}</p>
            <h1 className="mt-5 max-w-2xl font-serif text-[1.6rem] leading-[1.2] text-balance sm:text-[2.1rem]">{verdict.headline}</h1>
            <p className="mt-4 font-semibold tabular-nums">Confidence {percent(verdict.confidence)}</p>
          </div>
          <div aria-hidden="true" className="mt-5 grid items-end lg:mt-0" style={columns}>
            {voters.map((v, i) => (
              <Portrait key={v.agentId} agentId={v.agentId} className={`-ml-[21%] w-[142%] max-w-none lg:-ml-[38%] lg:w-[176%] ${i % 2 ? "" : "relative z-10"}`} />
            ))}
          </div>
        </div>
      </div>
      <div className={`${halves} pt-3`}>
        <ul className="grid lg:order-2 lg:self-start" style={columns}>
          {voters.map((v) => (
            <li key={v.agentId} className="min-w-0 px-0.5 text-center">
              <span className="block truncate text-[0.8rem] font-medium sm:text-base" title={agents.get(v.agentId)!.name}>
                {calledName(agents, v.agentId)}
              </span>
              <VoteChip vote={v.vote} />
              <span className="mt-0.5 block text-xs tabular-nums text-faint">
                {percent(v.confidence)}
                <span className="sr-only"> confident</span>
              </span>
            </li>
          ))}
        </ul>
        {children && <div className="mt-7 lg:order-1 lg:mt-3">{children}</div>}
      </div>
    </section>
  );
}
