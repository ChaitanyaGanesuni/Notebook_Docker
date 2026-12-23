import { after } from "next/server";
import { z } from "zod";
import { readSettings, sessionConfig } from "@/lib/settings";
import { ApiError, readBody, route } from "@/server/http";
import { stopRun } from "@/orchestration/runner";
import { applyRetention, beginRun, intakeSchema, sensitiveIn } from "@/server/sessions";

export const maxDuration = 300;

const query = z.object({
  search: z.string().trim().max(200).optional(),
  status: z.enum(["active", "completed"]).optional(),
  starred: z.enum(["true"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  offset: z.coerce.number().int().min(0).default(0),
});

export const GET = route(async ({ request, repo }) => {
  await applyRetention(repo);
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) throw new ApiError(422, "invalid_input", "Those filters are not valid.");
  const { search, status, starred, limit, offset } = parsed.data;
  return Response.json(await repo.listSessions({ search, status, starred: starred === "true", limit, offset }));
});

const createSchema = z.object({
  intake: intakeSchema,
  templateId: z.string().max(60).optional(),
  maxDebateRounds: z.number().int().min(2).max(5).optional(),
  /** Set after the person has seen the sensitive-data warning and chosen to go on. */
  sensitiveConfirmed: z.boolean().optional(),
});

/** Saves the problem and asks the Chairman to study it. */
export const POST = route(
  async ({ request, repo }) => {
    const body = await readBody(request, createSchema, 700_000);
    const settings = readSettings(await repo.rawSettings());
    if (settings.privacy.warnSensitive && !body.sensitiveConfirmed) {
      const found = sensitiveIn(body.intake);
      if (found.length) {
        throw new ApiError(422, "sensitive_data", `This looks like it contains ${found.join(" and ")}. It would be sent to your model provider.`, { found });
      }
    }
    const template = body.templateId ? (await repo.templates()).find((t) => t.id === body.templateId) : undefined;
    const config = sessionConfig(settings, {
      maxDebateRounds: body.maxDebateRounds ?? template?.maxDebateRounds,
      presetCouncil: template?.agentIds,
    });
    const session = await repo.createSession({ title: body.intake.problem.slice(0, 80), intake: body.intake, config });
    try {
      const run = await beginRun(repo, session, "prepare");
      after(() => run.done);
    } catch (error) {
      // Nothing started, for example because no key is set. Leave no empty session behind.
      await repo.deleteSession(session.id);
      throw error;
    }
    return Response.json({ id: session.id }, { status: 201 });
  },
  { perMinute: 10 },
);

export const DELETE = route(async ({ request, repo }) => {
  await readBody(request, z.object({ confirm: z.literal("delete everything", "Type the confirmation to delete all sessions.") }));
  // A meeting still in progress must stop, or it would go on spending money.
  for (const id of await repo.runningSessions()) stopRun(id);
  return Response.json({ deleted: await repo.deleteAllSessions() });
});
