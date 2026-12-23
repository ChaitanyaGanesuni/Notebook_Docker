import type { Repository } from "@/database/repository";
import type { SessionRecord } from "@/database/records";
import { startJob } from "@/execution/service";
import { readSettings, sessionConfig } from "@/lib/settings";
import { startRun } from "@/orchestration/runner";
import { DEMO_DELIVERABLES, DEMO_INTAKE } from "@/providers/demo-script";

/** Runs the scripted sample to the end and writes all of its documents. */
export async function finishedDemo(repo: Repository): Promise<SessionRecord> {
  const config = { ...sessionConfig(readSettings(null)), provider: "demo" as const, model: "sample" };
  const { id } = await repo.createSession({ title: "Sample", intake: DEMO_INTAKE, config, isDemo: true });
  await (await startRun(repo, (await repo.session(id))!, "prepare"))!.done;
  await (await startRun(repo, (await repo.session(id))!, "convene"))!.done;
  const session = (await repo.session(id))!;
  await Promise.all((["plan", ...DEMO_DELIVERABLES] as const).map(async (type) => (await startJob(repo, session, type))!.done));
  return session;
}
