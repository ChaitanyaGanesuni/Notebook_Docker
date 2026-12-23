import { AgentRegistry } from "@/agents/registry";
import type { SessionRecord } from "@/database/records";
import type { Repository } from "@/database/repository";
import { newId } from "@/lib/id";
import { readSettings } from "@/lib/settings";
import type { SessionStatus } from "@/lib/types";
import { CouncilError, toSessionError } from "@/providers/errors";
import { providerLimiter, resolveProvider, resolveResearch } from "@/providers/registry";
import { LiveSession, liveSessions } from "./live";
import { Orchestrator, type ResolvedModel } from "./orchestrator";

const LEASE_MS = 45_000;
const HEARTBEAT_MS = 15_000;

export type RunMode = "prepare" | "convene";

/** Work going on in the background. `done` settles when it ends and never rejects. */
export interface Running {
  done: Promise<void>;
}

/**
 * Starts work on a session in the background. The caller answers the browser
 * at once; progress arrives over the live stream. Returns null when the
 * session is already being worked on.
 */
export async function startRun(repo: Repository, session: SessionRecord, mode: RunMode): Promise<Running | null> {
  if (liveSessions.has(session.id)) return null;
  const leaseId = newId("run");
  // Claimed before anything else is awaited, so two quick taps cannot start two runs.
  const live = new LiveSession();
  liveSessions.set(session.id, live);

  let prepared: Awaited<ReturnType<typeof dependencies>>;
  try {
    // Credentials are checked up front: a missing key is reported now, not half-way in.
    prepared = await dependencies(repo, session, live);
    if (!(await repo.acquireLease(session.id, leaseId, LEASE_MS))) {
      liveSessions.delete(session.id);
      return null;
    }
    await repo.updateSession(session.id, { status: "running", error: null });
  } catch (error) {
    liveSessions.delete(session.id);
    throw error;
  }
  // Wrapped in an object: returning the bare promise would make callers wait for the whole meeting.
  return {
    done: work(repo, session, mode, live, leaseId, prepared).catch((error) => console.error(`Could not close session ${session.id}:`, error)),
  };
}

async function dependencies(repo: Repository, session: SessionRecord, live: LiveSession) {
  const settings = readSettings(await repo.rawSettings());
  const registry = new AgentRegistry(await repo.customAgents());
  const { config } = session;
  const options = { compatibleBaseUrl: settings.compatibleBaseUrl };

  const resolved = new Map<string, Promise<ResolvedModel>>();
  const resolveModel = (agentId: string): Promise<ResolvedModel> => {
    const choice = session.isDemo ? { provider: "demo" as const, model: "sample" } : (config.agentModels[agentId] ?? config);
    const key = `${choice.provider}|${choice.model}`;
    let entry = resolved.get(key);
    if (!entry) {
      entry = resolveProvider(repo, choice.provider, options).then((provider) => {
        if (!choice.model) throw new CouncilError("model_not_found", "No model is chosen. Pick one in Settings.");
        return { provider, model: choice.model, limiter: providerLimiter(repo.ownerId, choice.provider, choice.model) };
      });
      resolved.set(key, entry);
    }
    return entry;
  };
  await Promise.all(["chairman", ...session.council.map((m) => m.agentId)].map(resolveModel));
  const research = session.isDemo ? null : await resolveResearch(repo, config.research.provider);
  return { orchestrator: new Orchestrator({ session, repo, registry, live, resolveModel, research }), settings };
}

async function work(
  repo: Repository,
  session: SessionRecord,
  mode: RunMode,
  live: LiveSession,
  leaseId: string,
  { orchestrator, settings }: Awaited<ReturnType<typeof dependencies>>,
): Promise<void> {
  const heartbeat = setInterval(() => {
    repo.acquireLease(session.id, leaseId, LEASE_MS).then(
      (held) => {
        // Another server took over after a long pause. Two runners would corrupt the record.
        if (!held) live.controller.abort();
      },
      (error) => console.error("Could not renew the session lease:", error),
    );
  }, HEARTBEAT_MS);

  let status: SessionStatus;
  let error = null;
  try {
    if (mode === "prepare") {
      const brief = await orchestrator.prepare({ councilSize: settings.councilSize === "auto" ? undefined : settings.councilSize });
      status = brief.missing_information.some((m) => m.essential) ? "needs_input" : "council_ready";
    } else {
      await orchestrator.convene();
      status = "completed";
    }
  } catch (cause) {
    const aborted = cause instanceof CouncilError && cause.kind === "aborted";
    // A deleted session has nowhere to save its last step. That is not a fault.
    if (!(cause instanceof CouncilError) && (await repo.session(session.id).catch(() => null))) console.error(`Session ${session.id} stopped:`, cause);
    status = aborted ? "interrupted" : "failed";
    error = toSessionError(cause, live.state.stage ?? undefined);
  } finally {
    clearInterval(heartbeat);
  }

  try {
    await repo.updateSession(session.id, { status, error, ...(status === "completed" ? { completedAt: new Date().toISOString() } : {}) });
    await repo.releaseLease(session.id, leaseId);
  } finally {
    liveSessions.delete(session.id);
    live.update({ status, error });
  }
}

/** Asks a running meeting to stop. Finished work is kept and it can be resumed. */
export function stopRun(sessionId: string): boolean {
  const live = liveSessions.get(sessionId);
  live?.controller.abort();
  return Boolean(live);
}

/** A session still marked as running whose server has gone away is reported as interrupted. */
export async function settleStale(repo: Repository, session: SessionRecord): Promise<SessionRecord> {
  if (session.status !== "running" || liveSessions.has(session.id)) return session;
  if (session.leaseUntil !== null && session.leaseUntil > Date.now()) return session;
  const error = {
    kind: "aborted" as const,
    message: "The server stopped while the council was meeting.",
    hint: "Resume to continue from the last finished step.",
  };
  await repo.updateSession(session.id, { status: "interrupted", error });
  return { ...session, status: "interrupted", error };
}
