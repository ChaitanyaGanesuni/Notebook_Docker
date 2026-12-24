import { z } from "zod";
import { AgentRegistry } from "@/agents/registry";
import type { AgentDefinition } from "@/agents/types";
import type { CouncilEvent, SessionRecord } from "@/database/records";
import type { Repository } from "@/database/repository";
import { readSettings } from "@/lib/settings";
import { CATEGORIES, type AgentProfile, type Intake, type ProviderId, type Source, type UsageTotals } from "@/lib/types";
import { settleStale, type RunMode, startRun } from "@/orchestration/runner";
import { ANTHROPIC_MODELS } from "@/providers/anthropic";
import { modelCatalog } from "@/providers/registry";
import { findSensitive } from "@/security/untrusted";
import { ApiError, notFound } from "./http";

const optional = (max: number) => z.string().trim().max(max, `Keep this under ${max} characters.`).optional();

export const intakeSchema = z.object({
  problem: z.string().trim().min(15, "Describe the decision in a sentence or two.").max(6000, "Keep the problem under 6,000 characters. Put longer material in an attachment."),
  objective: optional(1000),
  category: z.enum([...CATEGORIES, "auto"]).optional(),
  budget: optional(300),
  timeline: optional(300),
  location: optional(300),
  resources: optional(1500),
  constraints: optional(1500),
  desiredOutcome: optional(1000),
  attachments: z
    .array(z.object({ name: z.string().trim().min(1).max(120), text: z.string().min(1).max(60_000, "Each attachment can hold up to 60,000 characters.") }))
    .max(5, "You can attach up to 5 documents.")
    .optional(),
});

/** Kinds of private data the person may not have meant to share with a model provider. */
export function sensitiveIn(intake: Intake): string[] {
  const all = [intake.problem, intake.objective, intake.budget, intake.resources, intake.constraints, intake.desiredOutcome, ...(intake.attachments ?? []).map((a) => a.text), ...(intake.answers ?? []).map((a) => a.answer)];
  return findSensitive(all.filter(Boolean).join("\n"));
}

export function profile({ id, name, role, description, expertise, personality, limitations, custom, person }: AgentDefinition): AgentProfile {
  return { id, name, role, description, expertise, personality, limitations, custom, person };
}

export async function requireSession(repo: Repository, id: string): Promise<SessionRecord> {
  const session = await repo.session(id);
  if (!session) throw notFound();
  return settleStale(repo, session);
}

/** Starts a run and reports clearly when it cannot start. */
export async function beginRun(repo: Repository, session: SessionRecord, mode: RunMode) {
  const run = await startRun(repo, session, mode);
  if (!run) throw new ApiError(409, "already_running", "The council is already working on this.");
  return run;
}

export interface Price {
  inputPerMillion: number;
  outputPerMillion: number;
}

export interface SessionView {
  session: Omit<SessionRecord, "leaseUntil">;
  events: CouncilEvent[];
  sources: Source[];
  usage: UsageTotals;
  agents: AgentProfile[];
  /** Price of the meeting's model, looked up only when the cost forecast is about to be shown. */
  price: Price | null;
}

export async function sessionView(repo: Repository, id: string): Promise<SessionView | null> {
  const found = await repo.session(id);
  if (!found) return null;
  const { leaseUntil: _lease, ...session } = await settleStale(repo, found);
  const [events, sources, usage, custom, price] = await Promise.all([
    repo.events(id),
    repo.sources(id),
    repo.usage(id),
    repo.customAgents(),
    session.status === "council_ready" ? priceOf(repo, session.config.provider, session.config.model) : null,
  ]);
  return { session, events, sources, usage, agents: new AgentRegistry(custom).everyone().map(profile), price };
}

/** Price of a model, or null when it is not published or cannot be looked up right now. */
export async function priceOf(repo: Repository, provider: ProviderId, model: string): Promise<Price | null> {
  if (provider === "demo") return { inputPerMillion: 0, outputPerMillion: 0 };
  if (provider === "anthropic") {
    const known = ANTHROPIC_MODELS[model];
    return known ? { inputPerMillion: known.input, outputPerMillion: known.output } : null;
  }
  try {
    const settings = readSettings(await repo.rawSettings());
    const catalog = await modelCatalog(repo, provider, { compatibleBaseUrl: settings.compatibleBaseUrl }, AbortSignal.timeout(5000));
    const info = catalog.models.find((m) => m.id === model);
    return info?.inputPerMillion != null && info.outputPerMillion != null ? { inputPerMillion: info.inputPerMillion, outputPerMillion: info.outputPerMillion } : null;
  } catch {
    return null;
  }
}

const lastSweep = new Map<string, number>();

/** Applies the owner's retention setting, at most once an hour. Starred sessions are kept. */
export async function applyRetention(repo: Repository): Promise<void> {
  const now = Date.now();
  if (now - (lastSweep.get(repo.ownerId) ?? 0) < 3_600_000) return;
  lastSweep.set(repo.ownerId, now);
  const { privacy } = readSettings(await repo.rawSettings());
  if (privacy.retentionDays > 0) await repo.deleteSessionsBefore(new Date(now - privacy.retentionDays * 86_400_000).toISOString());
}
