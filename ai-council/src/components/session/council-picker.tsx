"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PersonaSheet } from "@/components/persona";
import { Poster } from "@/components/poster";
import { Button, Heading, Notice, Sheet, Tag } from "@/components/ui";
import { CHAIRMAN_ID } from "@/agents/types";
import { api, describeError } from "@/lib/client";
import { estimateCost, estimateMeeting } from "@/lib/estimate";
import { compact, usd } from "@/lib/format";
import { SIMULATION_NOTE } from "@/lib/simulation";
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
  const [reading, setReading] = useState<AgentProfile | null>(null);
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
          {brief.stakes === "high" && <Tag tone="accent">High stakes</Tag>}
        </div>
        <h1 className="max-w-3xl font-serif text-3xl leading-tight text-balance">{session.title}</h1>
        <p className="prose-line mt-3 text-lg text-soft">{brief.restated_problem}</p>
        <p className="prose-line mt-2 text-soft">
          <span className="text-ink">Success means:</span> {brief.success_definition}
        </p>
        {brief.missing_information.length > 0 && (
          <details className="mt-3">
            <summary className="inline-flex min-h-10 list-none items-center text-sm font-medium text-link">What the council will have to assume</summary>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-soft">
              {brief.missing_information.map((m, i) => (
                <li key={i}>{m.item}</li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section>
        <Heading note={fixed ? "The sample meeting has a fixed council." : `Chosen for this problem. Keep ${MIN} to ${MAX}. Tap someone to see how they think.`}>Your council</Heading>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          <AnimatePresence initial={false}>
            {chosen.map((id) => {
              const agent = agents.get(id);
              return (
                agent && (
                  <motion.li key={id} layout initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.92 }} transition={{ duration: 0.22 }} className="relative">
                    <button type="button" onClick={() => setReading(agent)} aria-label={`About ${agent.name}`} className="block w-full">
                      <Poster agent={agent} className="h-52 rounded-card sm:h-60" />
                    </button>
                    {!fixed && (
                      <button
                        type="button"
                        disabled={chosen.length <= MIN}
                        onClick={() => setChosen(chosen.filter((c) => c !== id))}
                        aria-label={`Remove ${agent.name}`}
                        className="absolute top-41 right-0 grid size-11 place-items-center text-print disabled:hidden sm:top-49"
                      >
                        <svg viewBox="0 0 28 28" className="size-7 rounded-full bg-print" fill="none" stroke="var(--color-ink)" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                          <path d="m9.5 9.5 9 9m0-9-9 9" />
                        </svg>
                      </button>
                    )}
                    <h3 className="mt-2.5 leading-tight font-semibold">{agent.name}</h3>
                    <p className="text-sm text-soft">{agent.role}</p>
                    <p className="mt-1.5 text-sm leading-snug text-faint">{reasons.get(id) ?? "Added by you."}</p>
                  </motion.li>
                )
              );
            })}
          </AnimatePresence>
          {!fixed && chosen.length < MAX && (
            <li>
              <button type="button" onClick={() => setAdding(true)} className="flex h-52 w-full flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-line-strong text-soft hover:border-accent hover:text-ink sm:h-60">
                <svg viewBox="0 0 24 24" className="size-8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                Add an expert
              </button>
            </li>
          )}
        </ul>
        <p className="mt-6 text-sm text-soft">{agents.get(CHAIRMAN_ID)?.name} chairs the meeting and does not vote.</p>
        <p className="mt-1 text-sm text-faint">{SIMULATION_NOTE}</p>
      </section>

      {!fixed && (
        <section className="grid gap-6 sm:grid-cols-2">
          <fieldset>
            <legend className="mb-1.5 font-medium">Most debate rounds</legend>
            <div className="flex gap-2">
              {[2, 3, 4, 5].map((n) => (
                <label key={n} className={`flex min-h-11 flex-1 items-center justify-center rounded-[10px] border has-focus-visible:outline-2 has-focus-visible:outline-link ${rounds === n ? "border-accent bg-accent/12 font-semibold text-accent" : "border-line-strong text-soft"}`}>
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

      <Sheet open={adding} onClose={() => setAdding(false)} title="Add an expert" wide>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 md:grid-cols-4">
          {bench.map((agent) => (
            <li key={agent.id}>
              <button
                type="button"
                className="block w-full text-left disabled:opacity-40"
                aria-label={`Add ${agent.name}`}
                onClick={() => {
                  setChosen([...chosen, agent.id]);
                  setAdding(false);
                }}
              >
                <Poster agent={agent} className="h-40 rounded-card" />
                <span className="mt-2 block leading-tight font-semibold">{agent.name}</span>
                <span className="block text-sm text-soft">{agent.role}</span>
                <span className="mt-1 block text-sm leading-snug text-faint">{agent.description}</span>
              </button>
            </li>
          ))}
        </ul>
        {bench.length === 0 && <p className="text-soft">Every expert is already on the council. You can create your own in Settings.</p>}
      </Sheet>
      <PersonaSheet agent={reading} onClose={() => setReading(null)} />
    </div>
  );
}
