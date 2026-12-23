"use client";

import { motion } from "framer-motion";
import type { ReactNode } from "react";
import { Avatar } from "@/components/avatar";
import { Card, Heading, Notice } from "@/components/ui";
import { OutcomeBadge, VoteChip } from "@/components/votes";
import type { CouncilEvent, EventOf } from "@/database/records";
import { percent } from "@/lib/format";
import { VOTE_LABELS, VOTES, type AgentProfile, type Criterion } from "@/lib/types";
import type { Scoreboard } from "@/scoring";
import type { SessionView } from "@/server/sessions";
import { EvidenceList, SourceList } from "./evidence";
import { UsageLine } from "./live-room";

const LEVEL = { low: "text-soft", medium: "text-gold", high: "text-reject" } as const;

export function Verdict({ view, agents }: { view: SessionView; agents: Map<string, AgentProfile> }) {
  const find = <T extends CouncilEvent["type"]>(type: T) => view.events.find((e): e is EventOf<T> => e.type === type);
  const event = find("verdict");
  const alternatives = find("alternatives")?.payload;
  if (!event) return null;
  const { verdict: v, scoreboard, tally } = event.payload;
  const name = (id: string) => agents.get(id)?.name ?? id;

  return (
    <div className="space-y-10">
      <motion.section initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: "easeOut" }}>
        <p className="mb-3 font-semibold text-gold">The council&apos;s verdict</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <OutcomeBadge outcome={v.outcome} large />
          <span className="tabular-nums text-soft">Confidence {percent(v.confidence)}</span>
        </div>
        <h1 className="mt-4 max-w-4xl font-serif text-[1.9rem] leading-[1.22] text-balance sm:text-[2.6rem]">{v.headline}</h1>
        <p className="prose-line mt-4 text-lg text-soft">{v.executive_summary}</p>
        <div className="mt-5 space-y-3">
          {v.guard_note && <Notice tone="warning">{v.guard_note}</Notice>}
          {v.departs_from_majority && v.majority_note && (
            <Notice tone="warning" title="This verdict differs from the majority vote">
              {v.majority_note}
            </Notice>
          )}
          {v.human_verification.length > 0 && (
            <Notice title="Have a person check this first">
              <Items items={v.human_verification} />
            </Notice>
          )}
        </div>
      </motion.section>

      <div className="grid gap-x-10 gap-y-10 lg:grid-cols-[1.25fr_1fr]">
        <div className="space-y-10">
          {alternatives && (
            <section>
              <Heading note="Scored out of 10">The options</Heading>
              <Options options={alternatives.options} scoreboard={scoreboard} motionId={alternatives.motion.option_id} recommended={v.recommended_option_id} />
              <details className="mt-4">
                <summary className="inline-flex min-h-10 list-none items-center text-sm font-medium text-cyan">How the scores were made</summary>
                <ScoreTable scoreboard={scoreboard} criteria={view.session.config.criteria} />
                <p className="prose-line mt-3 text-sm text-faint">{scoreboard.method}</p>
              </details>
            </section>
          )}
          <section>
            <Heading>Why</Heading>
            <ul className="space-y-4">
              {v.reasoning.map((r, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex shrink-0 -space-x-3">
                    {r.agent_ids.slice(0, 3).map((id) => (
                      <Avatar key={id} agentId={id} className="h-11 w-9 rounded-md border border-line bg-navy" />
                    ))}
                  </span>
                  <p className="prose-line">
                    {r.point}
                    {r.agent_ids.length > 0 && <span className="block text-sm text-faint">{r.agent_ids.map(name).join(", ")}</span>}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <div className="space-y-10">
          <section>
            <Heading note={VOTES.filter((x) => tally.counts[x]).map((x) => `${tally.counts[x]} ${VOTE_LABELS[x].toLowerCase()}`).join(". ")}>The vote</Heading>
            <ul className="divide-y divide-line">
              {tally.votes.map((x) => (
                <li key={x.agentId} className="flex items-center gap-3 py-2">
                  <Avatar agentId={x.agentId} className="h-11 w-9 shrink-0 rounded-md bg-navy" />
                  <span className="min-w-0 flex-1">
                    {name(x.agentId)} <span className="text-sm text-faint">{agents.get(x.agentId)?.role}</span>
                  </span>
                  <span className="text-sm tabular-nums text-faint">{percent(x.confidence)}</span>
                  <VoteChip vote={x.vote} />
                </li>
              ))}
              {tally.absent.map((a) => (
                <li key={a.agentId} className="py-2 text-sm text-faint">
                  {name(a.agentId)} did not vote. {a.reason}
                </li>
              ))}
            </ul>
          </section>
          {v.dissent.length > 0 && (
            <section>
              <Heading>Dissent</Heading>
              <div className="space-y-3">
                {v.dissent.map((d, i) => (
                  <Card key={i} className="border-gold/35">
                    <p className="kicker mb-1 text-gold">{name(d.agent_id)}</p>
                    <p className="font-serif text-lg leading-snug">“{d.opinion}”</p>
                    <p className="mt-2 text-sm text-soft">{d.why_it_matters}</p>
                  </Card>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>

      <div className="grid gap-10 md:grid-cols-2">
        <Block title="Next steps" show={v.next_actions.length}>
          <ol className="space-y-3">
            {v.next_actions.map((a, i) => (
              <li key={i} className="border-l-2 border-gold/60 pl-4">
                <span className="text-sm font-semibold text-gold">{a.when}</span>
                <p>{a.action}</p>
              </li>
            ))}
          </ol>
        </Block>
        <Block title="Stop or change course if" show={v.stop_conditions.length}>
          <ul className="space-y-3">
            {v.stop_conditions.map((s, i) => (
              <li key={i} className="border-l-2 border-reject/70 pl-4">
                {s}
              </li>
            ))}
          </ul>
        </Block>
        <Block title="Still unknown" show={v.information_needed.length}>
          <Items items={v.information_needed} />
        </Block>
        <Block title="What you need" show={v.required_resources.length}>
          <dl className="space-y-2">
            {v.required_resources.map((r, i) => (
              <div key={i}>
                <dt className="font-semibold">{r.resource}</dt>
                <dd className="text-soft">{r.detail}</dd>
              </div>
            ))}
          </dl>
        </Block>
      </div>

      {v.roadmap.length > 0 && (
        <section>
          <Heading>Roadmap</Heading>
          <ol className="grid gap-3 md:grid-cols-3">
            {v.roadmap.map((phase, i) => (
              <li key={i}>
                <Card className="h-full">
                  <p className="text-sm font-semibold text-gold">{phase.timeframe}</p>
                  <h3 className="font-serif text-xl">{phase.phase}</h3>
                  <p className="mt-1 text-soft">{phase.goal}</p>
                  <Items items={phase.actions} className="mt-3 text-[0.95rem]" />
                </Card>
              </li>
            ))}
          </ol>
        </section>
      )}

      {v.key_risks.length > 0 && (
        <section>
          <Heading>Risks</Heading>
          <ul className="grid gap-3 md:grid-cols-2">
            {v.key_risks.map((r, i) => (
              <li key={i}>
                <Card className="h-full">
                  <p className="font-semibold">{r.risk}</p>
                  <p className="mt-1 text-sm text-faint">
                    <span className={LEVEL[r.likelihood]}>{r.likelihood[0].toUpperCase() + r.likelihood.slice(1)} likelihood</span>, <span className={LEVEL[r.impact]}>{r.impact} impact</span>
                  </p>
                  <p className="mt-2 text-soft">{r.mitigation}</p>
                </Card>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid gap-10 md:grid-cols-2">
        <Block title="Success looks like" show={v.success_metrics.length}>
          <table className="w-full text-left">
            <thead className="text-sm text-faint">
              <tr>
                <th className="pb-1 font-medium">Measure</th>
                <th className="pb-1 font-medium">Target</th>
                <th className="pb-1 font-medium">By</th>
              </tr>
            </thead>
            <tbody>
              {v.success_metrics.map((m, i) => (
                <tr key={i} className="border-t border-line align-top">
                  <td className="py-2 pr-3">{m.metric}</td>
                  <td className="py-2 pr-3">{m.target}</td>
                  <td className="py-2 text-soft">{m.by_when}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Block>
        <Block title="Evidence" show={v.supporting_evidence.length + v.conflicting_evidence.length}>
          <EvidenceList items={v.supporting_evidence} sources={view.sources} />
          {v.conflicting_evidence.length > 0 && (
            <>
              <h3 className="mt-4 mb-1 font-semibold">Against</h3>
              <Items items={v.conflicting_evidence} />
            </>
          )}
        </Block>
        <Block title="Expertise this council lacked" show={tally.missingExpertise.length}>
          <Items items={tally.missingExpertise} />
        </Block>
      </div>

      <section>
        <Heading>Sources</Heading>
        {view.sources.length > 0 ? <SourceList sources={view.sources} /> : <p className="prose-line text-soft">No web research was used in this meeting. Statements rest on what the models already knew, which may be out of date.</p>}
      </section>

      <p className="border-t border-line pt-4 text-sm text-faint">
        {view.session.isDemo ? "This sample was written by hand. No AI model was used." : "Written by AI models to support your decision. It is not professional advice and it can be wrong."}
        {!view.session.isDemo && <UsageLine usage={view.usage} />}
      </p>
    </div>
  );
}

function Options({ options, scoreboard, motionId, recommended }: { options: { id: string; title: string; summary: string; key_tradeoff: string; estimated_cost: string }[]; scoreboard: Scoreboard; motionId: string; recommended: string | null }) {
  return (
    <ul className="space-y-5">
      {options.map((o) => {
        const score = scoreboard.options.find((s) => s.optionId === o.id);
        const best = recommended === o.id;
        return (
          <li key={o.id}>
            <div className="flex items-baseline gap-3">
              <span className={`w-5 shrink-0 font-serif text-xl ${best ? "text-gold" : "text-faint"}`}>{o.id}</span>
              <h3 className="min-w-0 flex-1 font-semibold">
                {o.title}
                {(best || motionId === o.id) && <span className="ml-2 text-sm font-medium text-gold">{best ? "Recommended" : "Put to the vote"}</span>}
              </h3>
            </div>
            <div className="mt-2 ml-8 flex items-center gap-3">
              <div className="relative h-3 flex-1 border-l border-line-strong">
                {score?.total != null && (
                  <motion.div initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.7, ease: "easeOut" }} style={{ width: `${score.total * 10}%` }} className={`h-full origin-left rounded-r ${best ? "bg-gold" : "bg-chart-expected"}`} />
                )}
              </div>
              <span className="w-9 text-right font-semibold tabular-nums">{score?.total?.toFixed(1) ?? "–"}</span>
            </div>
            <div className="mt-2 ml-8 text-[0.95rem] text-soft">
              <p className="prose-line">{o.summary}</p>
              <p className="prose-line mt-1 text-faint">
                {o.key_tradeoff} Cost: {o.estimated_cost}.{score && score.spread >= 1.5 ? " Members disagree strongly about this one." : ""}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ScoreTable({ scoreboard, criteria }: { scoreboard: Scoreboard; criteria: Criterion[] }) {
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full min-w-80 text-sm tabular-nums">
        <thead>
          <tr className="text-faint">
            <th className="py-1.5 text-left font-medium">Criterion</th>
            <th className="py-1.5 text-right font-medium">Weight</th>
            {scoreboard.options.map((o) => (
              <th key={o.optionId} className="py-1.5 pl-3 text-right font-medium">
                {o.optionId}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {criteria.map((c) => (
            <tr key={c.id} className="border-t border-line">
              <td className="py-1.5">{c.label}</td>
              <td className="py-1.5 text-right text-faint">{c.weight}</td>
              {scoreboard.options.map((o) => (
                <td key={o.optionId} className="py-1.5 pl-3 text-right">
                  {o.criteria.find((x) => x.criterionId === c.id)?.mean?.toFixed(1) ?? "–"}
                </td>
              ))}
            </tr>
          ))}
          <tr className="border-t border-line-strong font-semibold">
            <td className="py-1.5">Weighted score</td>
            <td />
            {scoreboard.options.map((o) => (
              <td key={o.optionId} className="py-1.5 pl-3 text-right">
                {o.total?.toFixed(1) ?? "–"}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Block({ title, show, children }: { title: string; show: number; children: ReactNode }) {
  if (!show) return null;
  return (
    <section>
      <Heading>{title}</Heading>
      {children}
    </section>
  );
}

function Items({ items, className = "" }: { items: string[]; className?: string }) {
  return (
    <ul className={`list-disc space-y-1 pl-5 marker:text-faint ${className}`}>
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}
