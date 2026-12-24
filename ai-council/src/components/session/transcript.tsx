"use client";

import type { ReactNode } from "react";
import { CHAIRMAN_ID } from "@/agents/types";
import { Avatar } from "@/components/avatar";
import { colorOf } from "@/components/portrait";
import { VoteChip } from "@/components/votes";
import type { CouncilEvent, DebateTurn } from "@/database/records";
import { percent, plural } from "@/lib/format";
import { VOTE_LABELS, type AgentProfile, type Source } from "@/lib/types";
import { EvidenceList } from "./evidence";
import { calledName } from "./lines";

interface Props {
  events: CouncilEvent[];
  agents: Map<string, AgentProfile>;
  sources: Source[];
}

const STANCE = { rebut: "Disagrees", partially_concede: "Partly accepts", concede: "Accepts" } as const;
const SEVERITY = { minor: "Minor", material: "Serious", critical: "Critical" } as const;

/** The full record of the meeting, in the order it happened. */
export function Transcript({ events, agents, sources }: Props) {
  const name = (id: string) => agents.get(id)?.name ?? id;
  const called = (id: string) => calledName(agents, id);
  const objections = new Map(
    events.flatMap((e) => (e.type === "debate_turn" ? e.payload.objections.map((o) => [o.id, { ...o, from: e.agentId! }] as const) : [])),
  );
  return (
    <ol className="space-y-6">
      {events.map((event) => {
        const entry = render(event);
        return entry && <li key={event.seq}>{entry}</li>;
      })}
    </ol>
  );

  function render(event: CouncilEvent): ReactNode {
    switch (event.type) {
      case "brief":
      case "alternatives":
        return <Entry agentId={CHAIRMAN_ID} note={event.type === "brief" ? "opens the meeting" : "puts the options to the vote"} text={event.payload.statement} />;
      case "sources":
        return (
          <Aside>
            {event.payload.refs.length ? `${plural(event.payload.refs.length, "source")} found` : "No usable sources found"} for {plural(event.payload.queries.length, "search", "searches")}
            {event.payload.phase === "follow_up" ? " the experts asked for" : ""}:{" "}
            {event.payload.queries.map((q) => `“${q.query}”${q.error ? " (failed)" : ""}`).join(", ")}
          </Aside>
        );
      case "analysis": {
        const a = event.payload;
        return (
          <Entry agentId={event.agentId!} note="gives an opening position" text={a.statement} aside={<VoteChip vote={a.recommendation} />}>
            <Details label={`Reasoning, evidence and assumptions (confidence ${percent(a.confidence)})`}>
              <Group title={`Proposal: ${a.proposal.title}`}>{a.proposal.summary}</Group>
              <List title="Reasoning" items={a.reasoning} />
              {a.evidence.length > 0 && (
                <Group title="Evidence">
                  <EvidenceList items={a.evidence} sources={sources} />
                </Group>
              )}
              <List title="Conflicting evidence" items={a.conflicting_evidence} />
              <List title="Assumptions" items={a.assumptions} />
              <List title="Risks" items={a.risks.map((r) => `${r.risk} (${r.likelihood} likelihood, ${r.impact} impact). ${r.mitigation}`)} />
              <List title="Problems with the question" items={a.objections} />
              <List title="Limits of this view" items={a.limitations} />
            </Details>
          </Entry>
        );
      }
      case "fault_lines": {
        const f = event.payload;
        return (
          <Entry agentId={CHAIRMAN_ID} note="names the fault lines" text={f.statement}>
            <Details label={`Leading proposal and ${plural(f.fault_lines.length, "disagreement")}`}>
              <Group title={`Leading: ${f.leading_proposal.title}`}>
                {f.leading_proposal.summary}
                {f.leading_proposal.backed_by.length > 0 && ` Backed by ${f.leading_proposal.backed_by.map(name).join(", ")}.`}
              </Group>
              {f.fault_lines.map((line, i) => (
                <Group key={i} title={line.question}>
                  <ul className="space-y-1">
                    {line.sides.map((side, j) => (
                      <li key={j}>
                        <span className="font-medium text-ink">{side.agent_ids.map(name).join(", ") || "Open"}:</span> {side.position}
                      </li>
                    ))}
                  </ul>
                </Group>
              ))}
              <List title="Agreed" items={f.agreements} />
            </Details>
          </Entry>
        );
      }
      case "debate_turn":
        return <Turn agentId={event.agentId!} turn={event.payload} reply={event.stage === "right_of_reply"} />;
      case "round_closed":
        return (
          <Aside>
            Round {event.round} closed. {event.payload.reason}
          </Aside>
        );
      case "ballot": {
        const { ballot, cast } = event.payload;
        return (
          <Entry agentId={event.agentId!} note={`votes: ${VOTE_LABELS[cast.vote].toLowerCase()}`} text={ballot.statement} aside={<VoteChip vote={cast.vote} />}>
            <Details label={`Why, and on what conditions (confidence ${percent(cast.confidence)})`}>
              <Group title="Deciding argument">{cast.reason}</Group>
              <List title="Conditions" items={cast.conditions} />
              <List title="Expertise this council lacked" items={cast.missingExpertise} />
              {cast.conflictOfInterest && <Group title="Disclosed bias">{cast.conflictOfInterest}</Group>}
            </Details>
          </Entry>
        );
      }
      case "verdict":
        return <Entry agentId={CHAIRMAN_ID} note="gives the verdict" text={event.payload.verdict.statement} />;
      case "agent_failed":
        return (
          <Aside warn>
            {name(event.agentId!)} could not take part in this step. {event.payload.message}
          </Aside>
        );
      case "notice":
        return (
          <Aside warn={event.payload.level === "warning"}>
            {event.agentId ? `${name(event.agentId)}: ` : ""}
            {event.payload.message}
          </Aside>
        );
    }
  }

  function Entry({ agentId, note, text, aside, children }: { agentId: string; note: string; text: string; aside?: ReactNode; children?: ReactNode }) {
    return (
      <article className="flex gap-3">
        <Avatar agentId={agentId} className="mt-0.5 size-13" />
        <div className="min-w-0 flex-1">
          <p className="kicker flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              <span className="text-base font-bold" style={{ color: colorOf(agentId) }}>
                {name(agentId)}
              </span>{" "}
              {note}
            </span>
            {aside}
          </p>
          <p className="prose-line mt-1 font-serif text-[1.15rem] leading-[1.5]">{text}</p>
          {children}
        </div>
      </article>
    );
  }

  function Turn({ agentId, turn, reply }: { agentId: string; turn: DebateTurn; reply: boolean }) {
    const targets = [...new Set(turn.objections.map((o) => called(o.target_agent_id)))];
    const answers = [...new Set(turn.responses.map((r) => objections.get(r.objection_id)?.from).filter((x): x is string => Boolean(x)))].map(called);
    const note = targets.length ? `pushes back on ${targets.join(" and ")}` : answers.length ? `${reply ? "replies to" : "answers"} ${answers.join(" and ")}` : "speaks";
    return (
      <Entry agentId={agentId} note={note} text={turn.statement}>
        {turn.position.changed && (
          <p className="prose-line mt-2 rounded-lg border border-accent/40 bg-accent/8 px-3 py-2">
            <span className="font-semibold text-accent">Changed position.</span> {turn.position.reason}
          </p>
        )}
        {(turn.responses.length > 0 || turn.objections.length > 0 || turn.evidence.length > 0) && (
          <Details label={[turn.responses.length && plural(turn.responses.length, "answer"), turn.objections.length && plural(turn.objections.length, "objection")].filter(Boolean).join(" and ") || "Evidence"}>
            {turn.responses.map((r) => (
              <Group key={r.objection_id} title={`${STANCE[r.stance]}, on ${name(objections.get(r.objection_id)?.from ?? "")}'s objection`}>
                {objections.get(r.objection_id) && <p className="mb-1 border-l-2 border-line-strong pl-3 text-faint">{objections.get(r.objection_id)!.objection}</p>}
                {r.response}
              </Group>
            ))}
            {turn.objections.map((o) => (
              <Group key={o.id} title={`${SEVERITY[o.severity]} objection to ${name(o.target_agent_id)}`}>
                <p className="mb-1 border-l-2 border-line-strong pl-3 text-faint">“{o.challenged_claim}”</p>
                {o.objection}
              </Group>
            ))}
            {turn.evidence.length > 0 && (
              <Group title="Evidence">
                <EvidenceList items={turn.evidence} sources={sources} />
              </Group>
            )}
          </Details>
        )}
      </Entry>
    );
  }
}

function Details({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group mt-2">
      <summary className="-ml-2 inline-flex min-h-10 list-none items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-link hover:bg-raised">
        <svg viewBox="0 0 12 12" className="size-3 transition-transform group-open:rotate-90" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path d="m4 2 4 4-4 4" />
        </svg>
        {label}
      </summary>
      <div className="mt-2 space-y-4 rounded-card border border-line bg-panel p-4 text-soft">{children}</div>
    </details>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="prose-line">
      <h4 className="mb-1 font-semibold text-ink">{title}</h4>
      <div>{children}</div>
    </div>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <Group title={title}>
      <ul className="list-disc space-y-1 pl-5 marker:text-faint">
        {items.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </Group>
  );
}

function Aside({ children, warn = false }: { children: ReactNode; warn?: boolean }) {
  return <p className={`prose-line border-l-2 py-0.5 pl-4 text-sm ${warn ? "border-accent text-soft" : "border-line-strong text-faint"}`}>{children}</p>;
}
