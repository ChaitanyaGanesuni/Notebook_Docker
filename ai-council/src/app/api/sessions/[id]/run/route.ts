import { after } from "next/server";
import { z } from "zod";
import { readSettings, sessionConfig } from "@/lib/settings";
import { ApiError, readBody, route } from "@/server/http";
import { beginRun, requireSession } from "@/server/sessions";

export const maxDuration = 300;

const schema = z.object({
  /** Resume with the provider, model and limits now in Settings instead of the ones the meeting started with. */
  useCurrentSettings: z.boolean().optional(),
});

/** Starts the meeting, or continues one that was interrupted. */
export const POST = route<{ id: string }>(
  async ({ request, repo, params }) => {
    const { useCurrentSettings } = await readBody(request, schema);
    let session = await requireSession(repo, params.id);
    if (session.status === "completed") throw new ApiError(409, "already_completed", "This meeting has already finished.");
    if (useCurrentSettings && !session.isDemo) {
      const { provider, model, effort, agentModels, research, limits } = sessionConfig(readSettings(await repo.rawSettings()));
      // Criteria and rounds stay as they were: changing the rules part-way would make the scores meaningless.
      const config = { ...session.config, provider, model, effort, agentModels, research, limits };
      await repo.updateSession(session.id, { config });
      session = { ...session, config };
    }
    const run = await beginRun(repo, session, session.brief ? "convene" : "prepare");
    after(() => run.done);
    return Response.json({ ok: true }, { status: 202 });
  },
  { perMinute: 10 },
);
