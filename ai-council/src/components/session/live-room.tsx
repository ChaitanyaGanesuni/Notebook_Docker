"use client";

import { useMemo, useState } from "react";
import { CHAIRMAN_ID } from "@/agents/types";
import { Faces } from "@/components/avatar";
import { whoStyle } from "@/components/poster";
import { Caption, Cells, Floor, Seats, type Seat, type Tile } from "@/components/scene";
import { Button, Heading, Notice, Sheet, Tag } from "@/components/ui";
import type { CouncilEvent } from "@/database/records";
import { addressed } from "@/lib/addressed";
import { api, describeError } from "@/lib/client";
import { compact, plural, usd } from "@/lib/format";
import { SIMULATION_NOTE } from "@/lib/simulation";
import type { AgentProfile, Stage as StageName, UsageTotals } from "@/lib/types";
import { DebateState } from "@/orchestration/debate";
import { calledName, CHAIR_NOTES, toLines, type Line } from "./lines";
import { Stepper } from "./stepper";
import { Transcript } from "./transcript";
import type { Live } from "./use-live";
import { LiveWords } from "./words";

/** What each stage does, in the present tense. Shown while the stage is running. */
const DOING: Record<StageName, string> = {
  brief: "The Chairman is studying your case",
  research: "Searching for sources",
  independent_analysis: "Everyone is working alone. Nobody can see another member's answer",
  fault_lines: "The Chairman is looking for real disagreement",
  debate: "The debate is open",
  right_of_reply: "Last replies to open objections",
  alternatives: "The Chairman is drafting the options",
  ballot: "Everyone is voting, without seeing the other votes",
  verdict: "The Chairman is writing the verdict",
};

function councilSeats(council: string[], events: CouncilEvent[], agents: Map<string, AgentProfile>): Seat[] {
  const votes = new Map(events.flatMap((e) => (e.type === "ballot" ? [[e.agentId!, e.payload.cast.vote] as const] : [])));
  const gone = new Set(events.flatMap((e) => (e.type === "agent_failed" ? [e.agentId!] : [])));
  for (const e of events) if (e.agentId && e.type !== "agent_failed" && e.type !== "notice") gone.delete(e.agentId);
  return [CHAIRMAN_ID, ...council].flatMap((id) => {
    const agent = agents.get(id);
    return agent ? [{ agent, vote: votes.get(id), absent: gone.has(id) }] : [];
  });
}

/** The live meeting. Every word on this screen arrives from the server as a model writes it. */
export function LiveRoom({ live, agents }: { live: Live; agents: Map<string, AgentProfile> }) {
  const { view, state, turns, connection } = live;
  const { events, sources, session } = view;
  const { stage } = state;
  const [picked, setPicked] = useState<{ stage: StageName | null; id: string } | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const seats = councilSeats(session.council.map((m) => m.agentId), events, agents);
  const called = (id: string) => calledName(agents, id);
  const lines = useMemo(() => toLines(events, (id) => calledName(agents, id)), [events, agents]);
  const writing = turns.filter((t) => !t.ended && t.text);
  const thinking = turns.filter((t) => !t.ended && !t.text);

  // Openings and ballots happen side by side. Everything else has one speaker at a time.
  const together = stage === "independent_analysis" || stage === "ballot" || writing.length > 1;
  const tiles: Tile[] = seats
    .filter((s) => s.agent.id !== CHAIRMAN_ID)
    .map(({ agent, vote, absent }) => {
      const said = lines.findLast((l) => l.agentId === agent.id && l.stage === stage);
      const turn = turns.find((t) => t.agentId === agent.id);
      return { agent, vote, text: said?.text ?? turn?.text ?? "", state: said ? "done" : absent ? "absent" : turn?.text ? "writing" : "waiting" };
    });
  const alone = together && picked?.stage === stage ? tiles.find((t) => t.agent.id === picked?.id) : undefined;

  const now = writing[0];
  const last = lines.at(-1);
  const floor: (Line & { arriving: boolean }) | null = alone
    ? { agentId: alone.agent.id, stage: stage!, text: alone.text, note: alone.agent.role, target: null, arriving: alone.state === "writing" }
    : now
      ? { ...speakingNow(now.agentId, now.stage, now.text), arriving: true }
      : last
        ? { ...last, target: last.target ?? addressed(last.text, seats.map((s) => s.agent), last.agentId), arriving: false }
        : null;

  function speakingNow(agentId: string, at: StageName, text: string): Line {
    const owed = at === "debate" || at === "right_of_reply" ? nextTarget(events, agentId) : null;
    const target = addressed(text, seats.map((s) => s.agent), agentId) ?? owed;
    const note = CHAIR_NOTES[at] ?? (owed && target === owed ? `answers ${called(owed)}` : target ? `turns to ${called(target)}` : agents.get(agentId)!.role);
    return { agentId, stage: at, text, note, target };
  }

  async function stop() {
    setConfirmStop(false);
    try {
      await api(`/api/sessions/${session.id}/stop`, { method: "POST" });
    } catch (e) {
      setError(describeError(e).message);
    }
  }

  const speaker = floor && agents.get(floor.agentId);
  const cells = together && !alone;

  return (
    <div className="space-y-10">
      <section aria-label="The meeting" className="room mx-[calc(50%-50vw)] -mt-6" style={!cells && speaker ? whoStyle(speaker.id) : undefined}>
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 lg:py-4">
          <div className="min-w-0 flex-1">
            <Stepper stage={stage} />
          </div>
          {session.isDemo && <Tag>Sample script</Tag>}
        </div>

        {cells ? (
          <div className="mx-auto max-w-[96rem]">
            <Cells tiles={tiles} onSelect={(id) => setPicked({ stage, id })} />
          </div>
        ) : floor && speaker ? (
          <div className="mx-auto grid max-w-6xl lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-10 lg:px-4">
            <Floor speaker={speaker} target={floor.target ? agents.get(floor.target) : null} talking={floor.arriving} className="h-[34dvh] max-h-96 min-h-56 lg:h-[32rem] lg:max-h-none" />
            <div className="min-h-[17rem] px-4 pt-4 pb-4 lg:px-0 lg:py-6">
              <Caption speaker={speaker} note={floor.note}>
                <p className="font-serif text-[1.4rem] leading-[1.42] text-pretty sm:text-[1.7rem]">
                  {floor.text ? <LiveWords key={`${floor.agentId}:${floor.stage}`} text={floor.text} writing={floor.arriving} /> : <span className="font-sans text-base text-soft">Waiting for the first words from the model.</span>}
                </p>
              </Caption>
              {alone && (
                <Button className="mt-6" onClick={() => setPicked(null)}>
                  Show everyone
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-6xl px-4 py-16 text-center">
            <Faces ids={seats.map((s) => s.agent.id)} className="size-11 sm:size-20" />
            <p className="mt-5 font-serif text-2xl">{stage ? DOING[stage] : "Opening the meeting"}</p>
          </div>
        )}

        {!cells && (
          <div className="mx-auto max-w-6xl px-4 pt-3 pb-4">
            <Seats seats={seats} speaking={floor?.arriving ? [floor.agentId] : []} target={floor?.target} onSelect={together ? (id) => id !== CHAIRMAN_ID && setPicked({ stage, id }) : undefined} />
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1 basis-72 text-sm text-soft">
          <p role="status">
            {connection === "reconnecting" ? "Connection lost. The council carries on and this page will catch up." : stage && `${DOING[stage]}.`}
            {connection !== "reconnecting" && !together && thinking[0] && ` ${called(thinking[0].agentId)} is thinking.`}
          </p>
          {state.usage && !session.isDemo && <UsageLine usage={state.usage} />}
          <p className="mt-1 text-faint">{SIMULATION_NOTE}</p>
        </div>
        <Button variant="danger" onClick={() => setConfirmStop(true)}>
          Stop the meeting
        </Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}

      {events.length > 0 && (
        <section aria-label="Record so far">
          <Heading note="Newest first">Record so far</Heading>
          <Transcript events={[...events].reverse()} agents={agents} sources={sources} />
        </section>
      )}

      <Sheet open={confirmStop} onClose={() => setConfirmStop(false)} title="Stop the meeting?">
        <p className="text-soft">Finished statements are kept. You can resume later and pay only for what is left.</p>
        <div className="mt-5 flex gap-3">
          <Button variant="danger" onClick={stop}>
            Stop the meeting
          </Button>
          <Button onClick={() => setConfirmStop(false)}>Keep going</Button>
        </div>
      </Sheet>
    </div>
  );
}

/** The person whose objection this speaker has to answer first, if there is one. */
function nextTarget(events: CouncilEvent[], agentId: string): string | null {
  const state = new DebateState(events.filter((e) => e.type === "debate_turn"));
  return state.openFor(agentId)[0]?.from ?? null;
}

export function UsageLine({ usage }: { usage: UsageTotals }) {
  if (usage.calls === 0) return null;
  const priced = usage.unpricedCalls < usage.calls;
  return (
    <span className="block tabular-nums">
      {plural(usage.calls, "model call")}, {compact(usage.inputTokens + usage.outputTokens)} tokens
      {priced ? `, about ${usd(usage.costUsd)}${usage.unpricedCalls ? " or more" : ""}` : ", price unknown"}
    </span>
  );
}
