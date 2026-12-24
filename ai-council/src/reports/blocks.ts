import type { CouncilEvent, Deliverable, EventOf } from "@/database/records";
import { formatMoney, projectScenario, SCENARIO_LABELS, summariseBudget, type ScenarioName } from "@/execution/finance";
import { DELIVERABLES } from "@/execution/catalog";
import { CATEGORY_LABELS, EVIDENCE_LABELS, OUTCOME_LABELS, VOTE_LABELS, type Category } from "@/lib/types";
import { EXPORT_NOTE, exportName } from "@/lib/simulation";
import type { ReportBundle } from "./bundle";

/** A report is a flat list of blocks. Markdown and PDF both render this list, so they always agree. */
export type Block =
  | { type: "title"; text: string; subtitle: string }
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "paragraph"; text: string; tone?: "strong" | "muted" }
  | { type: "bullets"; items: string[] }
  | { type: "table"; columns: string[]; rows: string[][] }
  | { type: "quote"; text: string; by: string }
  | { type: "code"; language: string; text: string }
  | { type: "links"; items: { label: string; url: string; detail: string }[] };

const percent = (n: number) => `${Math.round(n * 100)}%`;
const day = (iso: string) => iso.slice(0, 10);

export function buildReport(bundle: ReportBundle): Block[] {
  const { session, events, agents, tasks, deliverables, options, sources } = bundle;
  const blocks: Block[] = [];
  const of = <T extends CouncilEvent["type"]>(type: T) => events.filter((e): e is EventOf<T> => e.type === type);
  const name = (id: string) => {
    const agent = agents.get(id);
    return agent ? exportName(agent) : id;
  };
  const who = (id: string) => {
    const agent = agents.get(id);
    return agent ? `${exportName(agent)}, ${agent.role}` : id;
  };
  const heading = (level: 1 | 2 | 3, text: string) => blocks.push({ type: "heading", level, text });
  const paragraph = (text: string | null | undefined, tone?: "strong" | "muted") => text && blocks.push({ type: "paragraph", text, tone });
  const bullets = (items: string[]) => items.length > 0 && blocks.push({ type: "bullets", items });
  const section = (level: 1 | 2 | 3, title: string, items: string[]) => {
    if (items.length === 0) return;
    heading(level, title);
    bullets(items);
  };

  blocks.push({ type: "title", text: session.title, subtitle: `AI Council report, ${day(session.completedAt ?? session.updatedAt)}` });
  if (session.isDemo) paragraph("This is the built-in sample. Its content was written in advance and no AI model was used.", "strong");
  paragraph("Written by AI models to support a decision. It is not professional advice, and it can be wrong. Check important facts before you act.", "muted");

  paragraph(EXPORT_NOTE, "muted");

  const verdictEvent = of("verdict")[0];
  if (session.verdict && verdictEvent) {
    const v = session.verdict;
    heading(1, "Verdict");
    paragraph(`${OUTCOME_LABELS[v.outcome]} (confidence ${percent(v.confidence)})`, "strong");
    paragraph(v.headline);
    paragraph(v.guard_note);
    paragraph(v.executive_summary);
    heading(2, "Why");
    bullets(v.reasoning.map((r) => (r.agent_ids.length ? `${r.point} (${r.agent_ids.map(name).join(", ")})` : r.point)));
    paragraph(v.majority_note);
    if (v.dissent.length) {
      heading(2, "Dissent");
      for (const d of v.dissent) {
        blocks.push({ type: "quote", text: d.opinion, by: who(d.agent_id) });
        paragraph(`Why it matters: ${d.why_it_matters}`);
      }
    }
    if (v.key_risks.length) {
      heading(2, "Risks");
      blocks.push({ type: "table", columns: ["Risk", "Likelihood", "Impact", "What to do"], rows: v.key_risks.map((r) => [r.risk, r.likelihood, r.impact, r.mitigation]) });
    }
    section(2, "Stop or change course if", v.stop_conditions);
    section(2, "Next steps", v.next_actions.map((a) => `${a.when}: ${a.action}`));
    if (v.roadmap.length) {
      heading(2, "Roadmap");
      for (const phase of v.roadmap) {
        heading(3, `${phase.phase} (${phase.timeframe})`);
        paragraph(phase.goal);
        bullets(phase.actions);
      }
    }
    if (v.success_metrics.length) {
      heading(2, "How to know it is working");
      blocks.push({ type: "table", columns: ["Measure", "Target", "By"], rows: v.success_metrics.map((m) => [m.metric, m.target, m.by_when]) });
    }
    if (v.required_resources.length) section(2, "What you need", v.required_resources.map((r) => `${r.resource}: ${r.detail}`));
    section(2, "Evidence", v.supporting_evidence.map((e) => `${EVIDENCE_LABELS[e.type]}: ${e.claim}${e.source_ids.length ? ` [${e.source_ids.join(", ")}]` : ""}`));
    section(2, "Conflicting evidence", v.conflicting_evidence);
    section(2, "Still unknown", v.information_needed);
    section(2, "Have a person check", v.human_verification);

    const { scoreboard, tally } = verdictEvent.payload;
    heading(1, "Options and vote");
    const alternatives = of("alternatives")[0];
    if (alternatives) {
      for (const o of alternatives.payload.options) {
        heading(3, `${o.id}. ${o.title}`);
        paragraph(`${o.summary} Trade-off: ${o.key_tradeoff} Estimated cost: ${o.estimated_cost}.`);
      }
      heading(2, "The motion");
      paragraph(alternatives.payload.motion.text);
    }
    heading(2, "Scores");
    const criteria = session.config.criteria;
    blocks.push({
      type: "table",
      columns: ["Criterion", "Weight", ...scoreboard.options.map((o) => o.optionId)],
      rows: [
        ...criteria.map((c) => [
          c.label,
          String(c.weight),
          ...scoreboard.options.map((o) => o.criteria.find((x) => x.criterionId === c.id)?.mean?.toFixed(1) ?? "not rated"),
        ]),
        ["Weighted score", "", ...scoreboard.options.map((o) => o.total?.toFixed(1) ?? "not rated")],
      ],
    });
    paragraph(scoreboard.method, "muted");
    heading(2, "Votes");
    blocks.push({
      type: "table",
      columns: ["Member", "Vote", "Confidence", "Reason"],
      rows: [
        ...tally.votes.map((x) => [who(x.agentId), VOTE_LABELS[x.vote], percent(x.confidence), [x.reason, x.conditions.length ? `Conditions: ${x.conditions.join(" ")}` : ""].filter(Boolean).join(" ")]),
        ...tally.absent.map((a) => [who(a.agentId), "Did not vote", "", a.reason]),
      ],
    });
    section(3, "Disclosed bias", tally.votes.filter((x) => x.conflictOfInterest).map((x) => `${who(x.agentId)}: ${x.conflictOfInterest}`));
    section(3, "Expertise the council lacked", tally.missingExpertise);
  }

  heading(1, "The question");
  paragraph(session.intake.problem);
  const facts: [string, string | undefined][] = [
    ["Goal", session.intake.objective],
    ["Budget", session.intake.budget],
    ["Timeline", session.intake.timeline],
    ["Location", session.intake.location],
    ["Resources", session.intake.resources],
    ["Constraints", session.intake.constraints],
    ["Desired outcome", session.intake.desiredOutcome],
    ["Category", session.category ? CATEGORY_LABELS[session.category as Category] : undefined],
  ];
  bullets(facts.filter(([, value]) => value?.trim()).map(([label, value]) => `${label}: ${value}`));
  bullets((session.intake.answers ?? []).filter((a) => a.answer.trim()).map((a) => `${a.question} ${a.answer}`));

  if (tasks.length) {
    heading(1, "Execution plan");
    const names = new Map(tasks.map((t) => [t.id, t.name]));
    blocks.push({
      type: "table",
      columns: ["Task", "Priority", "Owner", "Due", "Status", "Waits for"],
      rows: tasks.map((t) => [
        `${t.name}${t.externalAction ? (t.approvedAt ? " (approved)" : " (needs approval)") : ""}`,
        t.priority,
        t.owner,
        t.deadline ?? "",
        `${t.status.replace("_", " ")}, ${t.progress}%`,
        t.dependsOn.map((id) => names.get(id)).filter(Boolean).join("; "),
      ]),
    });
  }
  for (const d of deliverables) blocks.push(...deliverableBlocks(d));

  if (options.includeTranscript) {
    heading(1, "Full discussion");
    for (const e of events) {
      if (e.type === "brief" || e.type === "fault_lines" || e.type === "alternatives") {
        blocks.push({ type: "quote", text: e.payload.statement, by: who("chairman") });
      } else if (e.type === "analysis") {
        blocks.push({ type: "quote", text: e.payload.statement, by: `${who(e.agentId!)} (opening)` });
        bullets(e.payload.evidence.map((x) => `${EVIDENCE_LABELS[x.type]}: ${x.claim}${x.source_ids.length ? ` [${x.source_ids.join(", ")}]` : ""}`));
      } else if (e.type === "debate_turn") {
        blocks.push({ type: "quote", text: e.payload.statement, by: `${who(e.agentId!)} (${e.stage === "right_of_reply" ? "right of reply" : `round ${e.round}`})` });
        bullets([
          ...e.payload.responses.map((r) => `Answers ${r.objection_id} (${r.stance.replace("_", " ")}): ${r.response}`),
          ...e.payload.objections.map((o) => `Objection ${o.id} to ${name(o.target_agent_id)} (${o.severity}): ${o.objection}`),
        ]);
      } else if (e.type === "ballot") {
        blocks.push({ type: "quote", text: e.payload.ballot.statement, by: `${who(e.agentId!)} (vote: ${VOTE_LABELS[e.payload.cast.vote]})` });
      } else if (e.type === "agent_failed") {
        paragraph(`${who(e.agentId!)} could not take part in this step: ${e.payload.message}`, "muted");
      } else if (e.type === "notice" && e.payload.level === "warning") {
        paragraph(`${e.agentId ? `${who(e.agentId)}. ` : ""}${e.payload.message}`, "muted");
      }
    }
  }

  if (options.includeSources) {
    heading(1, "Sources");
    if (sources.length) {
      blocks.push({
        type: "links",
        items: sources.map((s) => ({
          label: `${s.ref}. ${s.title}`,
          url: s.url,
          detail: `${s.publisher}, published ${s.publishedAt ? day(s.publishedAt) : "date unknown"}, retrieved ${day(s.retrievedAt)}, ${s.quality.tier} source`,
        })),
      });
    } else {
      paragraph("No web research was used. Statements rest on what the models already knew, which may be out of date.");
    }
  }

  if (!session.isDemo) {
    heading(1, "How this was made");
    const { usage, session: s } = bundle;
    bullets([
      `Main model: ${s.config.model} through ${s.config.provider}`,
      `${usage.calls} model calls, ${(usage.inputTokens + usage.outputTokens).toLocaleString("en")} tokens`,
      usage.unpricedCalls === usage.calls ? "Cost unknown, because the provider published no price" : `Estimated cost: $${usage.costUsd.toFixed(3)}${usage.unpricedCalls ? " or more" : ""}`,
    ]);
  }
  return blocks;
}

export function deliverableBlocks(d: Deliverable): Block[] {
  const { content } = d;
  const blocks: Block[] = [{ type: "heading", level: 1, text: d.title }];
  if (content.data.title !== DELIVERABLES[d.type].label) blocks.push({ type: "paragraph", text: DELIVERABLES[d.type].label, tone: "muted" });
  blocks.push({ type: "paragraph", text: content.data.statement });

  if (content.kind === "document") {
    for (const s of content.data.sections) {
      blocks.push({ type: "heading", level: 2, text: s.heading });
      for (const text of s.paragraphs) blocks.push({ type: "paragraph", text });
      if (s.bullets.length) blocks.push({ type: "bullets", items: s.bullets });
      if (s.table?.rows.length) blocks.push({ type: "table", columns: s.table.columns, rows: s.table.rows });
      if (s.code) blocks.push({ type: "code", language: s.code.language, text: s.code.text });
    }
  } else if (content.kind === "budget") {
    const b = content.data;
    const sum = summariseBudget(b);
    const money = (n: number) => formatMoney(n, b.currency);
    blocks.push({
      type: "table",
      columns: ["Item", "Type", "Cost", `Over ${b.months} months`, "Basis"],
      rows: b.lines.map((l, i) => [l.item, l.frequency === "monthly" ? "Monthly" : "One time", money(sum.lines[i].cost), money(sum.lines[i].total), l.basis]),
    });
    blocks.push({
      type: "bullets",
      items: [
        `One-time costs: ${money(sum.oneTime)}`,
        `Monthly costs: ${money(sum.monthly)}`,
        `Total over ${b.months} months: ${money(sum.total)}`,
        ...(sum.remaining === null ? [] : [sum.remaining >= 0 ? `Left from ${money(b.available!)}: ${money(sum.remaining)}` : `Over the ${money(b.available!)} available by ${money(-sum.remaining)}`]),
      ],
    });
  } else {
    const p = content.data;
    const money = (n: number) => formatMoney(n, p.currency);
    const names = Object.keys(p.scenarios) as ScenarioName[];
    const results = names.map((n) => projectScenario(p.scenarios[n], p.months));
    const row = (label: string, pick: (i: number) => string) => [label, ...names.map((_, i) => pick(i))];
    blocks.push({
      type: "table",
      columns: ["", ...names.map((n) => SCENARIO_LABELS[n])],
      rows: [
        row(`Price per ${p.unit}`, (i) => money(p.scenarios[names[i]].price)),
        row("Units in month 1", (i) => String(results[i].months[0].units)),
        row(`Units in month ${p.months}`, (i) => String(results[i].months.at(-1)!.units)),
        row(`Revenue over ${p.months} months`, (i) => money(results[i].totalRevenue)),
        row("Profit after startup cost", (i) => money(results[i].totalProfit)),
        row("Most money tied up", (i) => money(Math.max(0, -results[i].lowestCash))),
        row("Money back by", (i) => (results[i].paybackMonth === null ? `Not within ${p.months} months` : `Month ${results[i].paybackMonth}`)),
        row("Units a month to break even", (i) => (results[i].breakEvenUnits === null ? "Each sale loses money" : String(results[i].breakEvenUnits))),
      ],
    });
    blocks.push({ type: "bullets", items: names.map((n) => `${SCENARIO_LABELS[n]}: ${p.scenarios[n].rationale}`) });
  }
  if (content.data.assumptions.length) {
    blocks.push({ type: "heading", level: 3, text: "Assumptions" }, { type: "bullets", items: content.data.assumptions });
  }
  return blocks;
}
