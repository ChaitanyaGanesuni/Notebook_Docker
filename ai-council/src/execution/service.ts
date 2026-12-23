import { AgentRegistry } from "@/agents/registry";
import { systemPrompt } from "@/agents/prompts";
import type { EventOf, SessionRecord } from "@/database/records";
import type { Repository } from "@/database/repository";
import { newId } from "@/lib/id";
import { readSettings } from "@/lib/settings";
import { BudgetTracker } from "@/orchestration/budget";
import type { Running } from "@/orchestration/runner";
import { caseFile, renderOptions } from "@/orchestration/context";
import { CouncilError, toSessionError } from "@/providers/errors";
import { generateStructured } from "@/providers/gateway";
import { providerLimiter, resolveProvider } from "@/providers/registry";
import { OUTCOME_LABELS, type SessionError } from "@/lib/types";
import type { FinalVerdict } from "@/voting";
import {
  budgetSchema,
  documentSchema,
  planSchema,
  projectionSchema,
  type DeliverableContent,
} from "./schemas";
import { DELIVERABLES, type DeliverableType } from "./catalog";
import { buildTasks } from "./tasks";

export type JobType = "plan" | DeliverableType;

export interface Job {
  type: JobType;
  status: "running" | "failed";
  startedAt: string;
  /** Characters the model has written so far. A real measure, not an animation. */
  written: number;
  error: SessionError | null;
}

const shared = globalThis as unknown as { __councilJobs?: Map<string, Map<JobType, Job>> };
const jobs = (shared.__councilJobs ??= new Map<string, Map<JobType, Job>>());

export function sessionJobs(sessionId: string): Job[] {
  return [...(jobs.get(sessionId)?.values() ?? [])];
}

/** Starts writing in the background. Returns null when the same item is already being written. */
export async function startJob(repo: Repository, session: SessionRecord, type: JobType): Promise<Running | null> {
  if (!session.verdict) throw new CouncilError("bad_request", "The council has to finish before it can write a plan.");
  const own = jobs.get(session.id) ?? new Map<JobType, Job>();
  jobs.set(session.id, own);
  if (own.get(type)?.status === "running") return null;

  const job: Job = { type, status: "running", startedAt: new Date().toISOString(), written: 0, error: null };
  own.set(type, job);
  let write: () => Promise<void>;
  try {
    write = await prepare(repo, session, type, job);
  } catch (error) {
    own.delete(type);
    throw error;
  }
  const done = write().then(
    () => void own.delete(type),
    (error) => {
      if (!(error instanceof CouncilError)) console.error(`Writing ${type} failed:`, error);
      job.status = "failed";
      job.error = toSessionError(error);
    },
  );
  return { done };
}

async function prepare(repo: Repository, session: SessionRecord, type: JobType, job: Job): Promise<() => Promise<void>> {
  const settings = readSettings(await repo.rawSettings());
  const registry = new AgentRegistry(await repo.customAgents());
  const { config } = session;
  const spec = type === "plan" ? null : DELIVERABLES[type];
  const author = registry.require(spec?.author ?? "execution_specialist");

  const choice = session.isDemo ? { provider: "demo" as const, model: "sample" } : (config.agentModels[author.id] ?? config);
  const provider = await resolveProvider(repo, choice.provider, { compatibleBaseUrl: settings.compatibleBaseUrl });
  const [sources, events] = await Promise.all([repo.sources(session.id), repo.events(session.id)]);
  const alternatives = events.find((e): e is EventOf<"alternatives"> => e.type === "alternatives");

  const budget = new BudgetTracker(config.limits, { calls: 0, failedCalls: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, unpricedCalls: 0 });
  const call = <T>(schema: Parameters<typeof generateStructured<T>>[0]["schema"], prompt: string) =>
    generateStructured<T>({
      provider,
      limiter: providerLimiter(repo.ownerId, choice.provider, choice.model),
      model: choice.model,
      effort: config.effort,
      system: systemPrompt(author),
      context: caseFile(session, sources),
      prompt,
      schema,
      schemaName: type,
      // Documents are longer than spoken turns.
      maxOutputTokens: Math.max(config.limits.maxOutputTokensPerCall, 16_000),
      timeoutMs: config.limits.callTimeoutSeconds * 1000,
      signal: new AbortController().signal,
      meta: { sessionId: session.id, agentId: author.id, stage: "execution", round: 0 },
      authorize: () => budget.authorize(),
      onRecord: async (record) => {
        await repo.recordCall(record);
        budget.add(record);
      },
      onProgress: (characters) => {
        job.written = characters;
      },
    });

  const decision = renderDecision(session.verdict!, alternatives ? renderOptions(alternatives.payload) : "");
  const today = new Date().toISOString().slice(0, 10);

  if (!spec) {
    return async () => {
      const plan = await call(
        planSchema,
        `${decision}

Write the execution plan for this verdict as 8 to 18 tasks.
- Start with the smallest task that tests the riskiest assumption. The first task must be finishable within 48 hours.
- Count the hours. The tasks due each week must fit the person's stated weekly hours, and the total must fit their money.
- If the verdict is not to go ahead, or more information is needed, plan the steps that find the answer or carry out the safer alternative. Do not plan the rejected option.
- Turn the verdict's conditions and stop signals into decision tasks with dates and numbers.
- Set external_action to true for anything that spends money, publishes, contacts people, signs something or changes a live system. The person must approve those first.
- depends_on lists keys of tasks that must finish first.
- Today is ${today}. due_in_days counts from today.`,
      );
      await repo.replaceTasks(session.id, buildTasks(plan, today, () => newId("tsk")));
    };
  }

  return async () => {
    const prompt = `${decision}

Write this deliverable: ${spec.label}.
${spec.brief}
- Make it specific to this case and consistent with the verdict and its conditions. If the verdict was not to go ahead, write what is still useful to the person and say so at the start.
- It must be usable as it stands. No placeholders such as "add details here".
- List what you assumed in assumptions. Never invent sources, links, statistics or real company names.
- This is a draft for the person to review. Do not say that anything has been done.
- Today is ${today}.${spec.kind === "document" ? "\n- Use a table when items share the same attributes, otherwise set table to null. Use code only for real code, schemas or text diagrams, otherwise set it to null." : ""}`;
    let content: DeliverableContent;
    if (spec.kind === "budget") content = { kind: "budget", data: await call(budgetSchema, prompt), author: author.id };
    else if (spec.kind === "projection") content = { kind: "projection", data: await call(projectionSchema, prompt), author: author.id };
    else content = { kind: "document", data: await call(documentSchema, prompt), author: author.id };

    // A rewrite replaces the older version of the same document.
    const older = (await repo.deliverables(session.id)).filter((d) => d.type === type);
    await repo.addDeliverable(session.id, { type: type as DeliverableType, title: content.data.title, content });
    for (const old of older) await repo.deleteDeliverable(session.id, old.id);
  };
}

function renderDecision(v: FinalVerdict, options: string): string {
  const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n") || "- none";
  return `The council has reached its verdict.

Outcome: ${OUTCOME_LABELS[v.outcome]}
Decision: ${v.headline}
Summary: ${v.executive_summary}
${options ? `Options considered:\n${options}\n` : ""}Risks and mitigations:
${list(v.key_risks.map((r) => `${r.risk}: ${r.mitigation}`))}
Roadmap:
${list(v.roadmap.map((p) => `${p.phase} (${p.timeframe}): ${p.goal}`))}
Success metrics:
${list(v.success_metrics.map((m) => `${m.metric}: ${m.target} by ${m.by_when}`))}
Stop signals:
${list(v.stop_conditions)}
Information still needed:
${list(v.information_needed)}`;
}
