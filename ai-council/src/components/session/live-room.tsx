"use client";

import { useState } from "react";
import { CHAIRMAN_ID } from "@/agents/types";
import { Stage, type Seat } from "@/components/stage";
import { Button, Card, Notice, Sheet } from "@/components/ui";
import type { CouncilEvent } from "@/database/records";
import { api, describeError } from "@/lib/client";
import { compact, plural, usd } from "@/lib/format";
import type { AgentProfile, Stage as StageName, UsageTotals } from "@/lib/types";
import { DebateState } from "@/orchestration/debate";
import { Stepper } from "./stepper";
import { Transcript } from "./transcript";
import type { Live } from "./use-live";
import { LiveWords } from "./words";

/** What each stage does, in the present tense. Shown while the stage is running. */
const DOING: Record<StageName, string> = {
  brief: "The Chairman is studying your case",
  research: "Searching for sources",
  independent_analysis: "Experts are working alone. None of them can see the others' answers",
  fault_lines: "The Chairman is looking for real disagreement",
  debate: "The debate is open",
  right_of_reply: "Last replies to open objections",
  alternatives: "The Chairman is drafting the options",
  ballot: "Experts are voting in secret",
  verdict: "The Chairman is writing the verdict",
};

export function councilSeats(live: Live["view"], events: CouncilEvent[], agents: Map<string, AgentProfile>): Seat[] {
  const votes = new Map(events.flatMap((e) => (e.type === "ballot" ? [[e.agentId!, e.payload.cast.vote] as const] : [])));
  const gone = new Set(events.flatMap((e) => (e.type === "agent_failed" ? [e.agentId!] : [])));
  for (const e of events) if (e.agentId && e.type !== "agent_failed" && e.type !== "notice") gone.delete(e.agentId);
  const ids = [CHAIRMAN_ID, ...live.session.council.map((m) => m.agentId)];
  return ids.flatMap((id) => {
    const agent = agents.get(id);
    return agent ? [{ agent, vote: votes.get(id), absent: gone.has(id) }] : [];
  });
}

/** The live meeting. Every word on this screen arrives from the server as a model writes it. */
export function LiveRoom({ live, agents }: { live: Live; agents: Map<string, AgentProfile> }) {
  const { view, state, turns, connection } = live;
  const { events, sources, session } = view;
  const [chosen, setChosen] = useState<string | null>(null);
  const [confirmStop, setConfirmStop] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const writing = turns.filter((t) => !t.ended);
  const focus = turns.find((t) => t.agentId === chosen) ?? writing.find((t) => t.text) ?? turns[0] ?? null;
  const others = turns.filter((t) => t !== focus);
  const speaker = focus ? agents.get(focus.agentId) : undefined;
  const target = focus?.stage === "debate" ? nextTarget(events, focus.agentId) : null;

  async function stop() {
    setConfirmStop(false);
    try {
      await api(`/api/sessions/${session.id}/stop`, { method: "POST" });
    } catch (e) {
      setError(describeError(e).message);
    }
  }

  return (
    <div className="space-y-5">
      <Stepper stage={state.stage} />
      <Card className="relative overflow-hidden bg-navy px-2 pt-3 pb-5 sm:px-5">
        <Stage seats={councilSeats(view, events, agents)} speaking={writing.map((t) => t.agentId)} target={target} focus={turns.length > 1 ? (focus?.agentId ?? null) : null} onSelect={turns.length > 1 ? setChosen : undefined} />
        <div className="mx-auto mt-7 min-h-52 max-w-2xl px-2" aria-live="off">
          {focus && speaker ? (
            <>
              <p className="kicker">
                <span className="text-gold">{speaker.name}</span>, {speaker.role}
                {target && agents.get(target) && `, answering ${agents.get(target)!.name}`}
              </p>
              {focus.text ? (
                <p className="mt-2 font-serif text-[1.35rem] leading-[1.45] text-pretty sm:text-[1.6rem]">
                  <LiveWords key={focus.key} text={focus.text} writing={!focus.ended} />
                </p>
              ) : (
                <p className="mt-2 text-soft">
                  Waiting for the first words from the model
                  <span className="caret" aria-hidden="true" />
                </p>
              )}
              {others.length > 0 && (
                <ul className="mt-5 space-y-1 border-t border-line pt-3">
                  {others.map((t) => (
                    <li key={t.key}>
                      <button type="button" onClick={() => setChosen(t.agentId)} className="flex min-h-10 w-full items-baseline gap-2 rounded-lg px-1 text-left text-sm hover:bg-raised">
                        <span className="w-20 shrink-0 font-semibold text-soft">{agents.get(t.agentId)?.name}</span>
                        <span className="min-w-0 truncate text-faint" dir="auto">
                          {t.text ? t.text.slice(-90) : "waiting for the model"}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="text-soft">{state.stage ? `${DOING[state.stage]}.` : "Opening the meeting."}</p>
          )}
        </div>
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-faint" role="status">
          {connection === "reconnecting" ? "Connection lost. The council carries on and this page will catch up." : state.stage && `${DOING[state.stage]}.`}
          {state.usage && !session.isDemo && <UsageLine usage={state.usage} />}
        </p>
        <Button variant="danger" onClick={() => setConfirmStop(true)}>
          Stop the meeting
        </Button>
      </div>
      {error && <Notice tone="error">{error}</Notice>}

      {events.length > 0 && (
        <section aria-label="Record so far">
          <h2 className="mb-4 font-serif text-[1.45rem]">Record so far</h2>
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
