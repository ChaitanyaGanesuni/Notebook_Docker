import { after } from "next/server";
import { readSettings, sessionConfig } from "@/lib/settings";
import { DEMO_INTAKE } from "@/providers/demo-script";
import { DEFAULT_CRITERIA } from "@/scoring";
import { route } from "@/server/http";
import { beginRun } from "@/server/sessions";

/** Opens the scripted sample meeting. It is marked as a sample for good and never calls a model. */
export const POST = route(
  async ({ repo }) => {
    const defaults = sessionConfig(readSettings(null));
    const config = { ...defaults, provider: "demo" as const, model: "sample", criteria: DEFAULT_CRITERIA, research: { ...defaults.research, provider: "none" as const } };
    const session = await repo.createSession({ title: "Sample meeting", intake: DEMO_INTAKE, config, isDemo: true });
    const run = await beginRun(repo, session, "prepare");
    after(() => run.done);
    return Response.json({ id: session.id }, { status: 201 });
  },
  { perMinute: 10 },
);
