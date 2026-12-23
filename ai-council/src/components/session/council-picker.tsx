"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Avatar } from "@/components/avatar";
import { Button, Card, Heading, Notice, Sheet, Tag } from "@/components/ui";
import { CHAIRMAN_ID } from "@/agents/types";
import { api, describeError } from "@/lib/client";
import { estimateCost, estimateMeeting } from "@/lib/estimate";
import { compact, usd } from "@/lib/format";
import { CATEGORY_LABELS, type AgentProfile, type Category } from "@/lib/types";
import type { SessionView } from "@/server/sessions";

const MIN = 3;
const MAX = 7;

interface Props {
  view: SessionView;
  agents: Map<string, AgentProfile>;
  onStarted: () => void;
}

export function CouncilPicker({ view, agents, onStarted }: Props) {
  const { session, price } = view;
  const brief = session.brief!;
  const fixed = session.isDemo;
  const reasons = new Map(session.council.map((m) => [m.agentId, m.reason]));
  const [chosen, setChosen] = useState(session.council.map((m) => m.agentId));
  const [rounds, setRounds] = useState(session.config.maxDebateRounds);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [templateName, setTemplateName] = useState("");
  const [naming, setNaming] = useState(false);

  const bench = [...agents.values()].filter((a) => a.id !== CHAIRMAN_ID && !chosen.includes(a.id));
  const estimate = estimateMeeting({ members: Math.max(chosen.length, MIN), rounds, research: session.config.research.provider !== "none" });
  const mixed = Object.keys(session.config.agentModels).some((id) => id === CHAIRMAN_ID || chosen.includes(id));

  async function convene() {
    setBusy(true);
    setError(null);
    try {
      const changed = rounds !== session.config.maxDebateRounds || chosen.join() !== session.council.map((m) => m.agentId).join();
      if (changed) await api(`/api/sessions/${session.id}/council`, { method: "PUT", body: { agentIds: chosen, maxDebateRounds: rounds } });
      await api(`/api/sessions/${session.id}/run`, { method: "POST", body: {} });
      onStarted();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  }

  async function saveTemplate() {
    setError(null);
    try {
      await api("/api/templates", { method: "POST", body: { name: templateName, agentIds: chosen, maxDebateRounds: rounds } });
      setSaved(templateName);
      setNaming(false);
      setTemplateName("");
    } catch (e) {
      setError(describeError(e));
    }
  }

  return (
    <div className="space-y-8">
      <section>
        <div className="mb-3 flex flex-wrap gap-2">
          <Tag>{CATEGORY_LABELS[brief.category as Category]}</Tag>
          <Tag>{{ low: "Simple", moderate: "Moderately complex", high: "Complex" }[brief.complexity]}</Tag>
          {brief.stakes === "high" && <Tag tone="gold">High stakes</Tag>}
        </div>
        <h1 className="max-w-3xl font-serif text-3xl leading-tight text-balance">{session.title}</h1>
        <p className="prose-line mt-3 text-lg text-soft">{brief.restated_problem}</p>
        <p className="prose-line mt-2 text-soft">
          <span className="text-ink">Success means:</span> {brief.success_definition}
        </p>
        {brief.missing_information.length > 0 && (
          <details className="mt-3">
            <summary className="inline-flex min-h-10 list-none items-center text-sm font-medium text-cyan">What the council will have to assume</summary>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-soft">
              {brief.missing_information.map((m, i) => (
                <li key={i}>{m.item}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section>
        <Heading note={fixed ? "The sample meeting has a fixed council." : `Chosen for this problem. Keep ${MIN} to ${MAX}.`} action={!fixed && <Button onClick={() => setAdding(true)} disabled={chosen.length >= MAX}>Add an expert</Button>}>
          Your council
        </Heading>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <AnimatePresence initial={false}>
            {chosen.map((id) => {
              const agent = agents.get(id);
              return (
                agent && (
                  <motion.li key={id} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.96 }} transition={{ duration: 0.22 }}>
                    <Card className="flex h-full gap-4">
                      <Avatar agentId={id} className="h-22 w-19 shrink-0 rounded-lg bg-navy" />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-serif text-xl leading-tight">{agent.name}</h3>
                        <p className="text-sm font-semibold text-gold">{agent.role}</p>
                        <p className="mt-1.5 text-[0.95rem] text-soft">{reasons.get(id) ?? "Added by you."}</p>
                        <p className="mt-1.5 text-sm text-faint">{agent.expertise.join(", ")}</p>
                        {!fixed && (
                          <Button variant="quiet" className="mt-1 -ml-3 min-h-10 px-3 text-sm" disabled={chosen.length <= MIN} onClick={() => setChosen(chosen.filter((c) => c !== id))} aria-label={`Remove ${agent.name}`}>
                            Remove
                          </Button>
                        )}
                      </div>
                    </Card>
                  </motion.li>
                )
              );
            })}
          </AnimatePresence>
        </ul>
        <p className="mt-3 text-sm text-faint">Meridian, the Chairman, runs the meeting and does not vote.</p>
      </section>

      {!fixed && (
        <section className="grid gap-6 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-1.5 font-medium">Most debate rounds</legend>
            <div className="flex gap-2">
              {[2, 3, 4, 5].map((n) => (
                <label key={n} className={`flex min-h-11 flex-1 items-center justify-center rounded-[10px] border has-focus-visible:outline-2 has-focus-visible:outline-cyan ${rounds === n ? "border-gold bg-gold/12 font-semibold text-gold" : "border-line-strong text-soft"}`}>
                  <input type="radio" name="rounds" value={n} checked={rounds === n} onChange={() => setRounds(n)} className="sr-only" />
                  {n}
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-sm text-faint">Openings are round 1. The debate stops early when no serious objection is left.</p>
          </fieldset>
          <div>
            <p className="mb-1.5 font-medium">Expected use</p>
            <p className="tabular-nums text-soft">
              About {estimate.calls} model calls and {compact(estimate.inputTokens + estimate.outputTokens)} tokens.{" "}
              {price && !mixed ? `Roughly ${usd(estimateCost(estimate, price))} at listed prices.` : "Price depends on the models you chose."}
            </p>
            <p className="mt-1.5 text-sm text-faint">
              A forecast, not a quote. The meeting stops at {session.config.limits.maxCostUsd === null ? `${compact(session.config.limits.maxTotalTokens)} tokens` : `$${session.config.limits.maxCostUsd}`} whatever happens.
            </p>
          </div>
        </section>
      )}

      {error && (
        <Notice tone="error" title={error.message}>
          {error.hint}
        </Notice>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" className="min-h-13 w-full px-7 text-lg sm:w-auto" onClick={convene} busy={busy}>
          {busy ? "Starting" : "Start the meeting"}
        </Button>
        {!fixed && !naming && <Button onClick={() => setNaming(true)}>Save this council as a template</Button>}
        {saved && !naming && <span role="status" className="text-sm text-approve">Saved as “{saved}”.</span>}
      </div>
      {naming && (
        <form
          className="flex max-w-lg gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void saveTemplate();
          }}
        >
          <input aria-label="Template name" autoFocus required minLength={2} maxLength={60} placeholder="Template name" value={templateName} onChange={(e) => setTemplateName(e.target.value)} className="field" />
          <Button type="submit">Save</Button>
          <Button variant="quiet" onClick={() => setNaming(false)}>
            Cancel
          </Button>
        </form>
      )}

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add an expert">
        <ul className="divide-y divide-line">
          {bench.map((agent) => (
            <li key={agent.id} className="flex items-center gap-3 py-3">
              <Avatar agentId={agent.id} className="h-15 w-13 shrink-0 rounded-md bg-navy" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {agent.name}, {agent.role}
                </p>
                <p className="text-sm text-soft">{agent.description}</p>
              </div>
              <Button
                aria-label={`Add ${agent.name}`}
                onClick={() => {
                  setChosen([...chosen, agent.id]);
                  if (chosen.length + 1 >= MAX) setAdding(false);
                }}
                disabled={chosen.length >= MAX}
              >
                Add
              </Button>
            </li>
          ))}
          {bench.length === 0 && <li className="py-3 text-soft">Every expert is already on the council. You can create your own in Settings.</li>}
        </ul>
      </Sheet>
    </div>
  );
}
