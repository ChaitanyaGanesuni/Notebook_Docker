import type { SessionRecord } from "@/database/records";
import type { Repository } from "@/database/repository";
import { readSettings, sessionConfig } from "@/lib/settings";
import type { Intake, SessionConfig } from "@/lib/types";
import { startRun } from "@/orchestration/runner";

type ConfigPatch = Omit<Partial<SessionConfig>, "limits" | "research"> & { limits?: Partial<SessionConfig["limits"]>; research?: Partial<SessionConfig["research"]> };

/** Saves a problem without starting anything. */
export async function openSession(repo: Repository, intake: Intake | string, patch: ConfigPatch = {}): Promise<SessionRecord> {
  const base = sessionConfig(readSettings(null));
  const config: SessionConfig = {
    ...base, provider: "compatible", model: "test/model", ...patch,
    limits: { ...base.limits, ...patch.limits },
    research: { ...base.research, ...patch.research },
  };
  const full = typeof intake === "string" ? { problem: intake } : intake;
  return repo.createSession({ title: full.problem.slice(0, 60), intake: full, config });
}

/** Runs one step to its end and returns the session as it was saved. */
export async function run(repo: Repository, id: string, mode: "prepare" | "convene"): Promise<SessionRecord> {
  const running = await startRun(repo, (await repo.session(id))!, mode);
  if (!running) throw new Error("The session was already running.");
  await running.done;
  return (await repo.session(id))!;
}

export async function hold(repo: Repository, intake: Intake | string, patch: ConfigPatch = {}): Promise<SessionRecord> {
  const { id } = await openSession(repo, intake, patch);
  const prepared = await run(repo, id, "prepare");
  if (prepared.status !== "council_ready") return prepared;
  return run(repo, id, "convene");
}
