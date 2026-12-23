import { after } from "next/server";
import { z } from "zod";
import { readSettings } from "@/lib/settings";
import { ApiError, readBody, route } from "@/server/http";
import { beginRun, requireSession, sensitiveIn } from "@/server/sessions";

export const maxDuration = 300;

const schema = z.object({
  answers: z.array(z.object({ question: z.string().max(400), answer: z.string().trim().max(2000) })).max(6).optional(),
  sensitiveConfirmed: z.boolean().optional(),
});

/** Studies the problem again, with the person's answers to the follow-up questions if there are any. */
export const POST = route<{ id: string }>(
  async ({ request, repo, params }) => {
    const { answers, sensitiveConfirmed } = await readBody(request, schema);
    let session = await requireSession(repo, params.id);
    const events = await repo.events(session.id);
    if (events.some((e) => e.type === "analysis")) throw new ApiError(409, "already_convened", "The council has already met. Start a new meeting to change the question.");
    if (answers) {
      const intake = { ...session.intake, answers };
      const { privacy } = readSettings(await repo.rawSettings());
      const found = privacy.warnSensitive && !sensitiveConfirmed ? sensitiveIn({ problem: "", answers }) : [];
      if (found.length) throw new ApiError(422, "sensitive_data", `Your answers seem to contain ${found.join(" and ")}. They would be sent to your model provider.`, { found });
      await repo.updateSession(session.id, { intake });
      session = { ...session, intake };
    }
    const run = await beginRun(repo, session, "prepare");
    after(() => run.done);
    return Response.json({ ok: true }, { status: 202 });
  },
  { perMinute: 10 },
);
