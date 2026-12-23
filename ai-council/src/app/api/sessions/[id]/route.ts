import { z } from "zod";
import { stopRun } from "@/orchestration/runner";
import { notFound, readBody, route } from "@/server/http";
import { requireSession, sessionView } from "@/server/sessions";

export const GET = route<{ id: string }>(async ({ repo, params }) => {
  const view = await sessionView(repo, params.id);
  if (!view) throw notFound();
  return Response.json(view);
});

const patchSchema = z.object({
  title: z.string().trim().min(1, "Give it a name.").max(120).optional(),
  starred: z.boolean().optional(),
});

export const PATCH = route<{ id: string }>(async ({ request, repo, params }) => {
  await requireSession(repo, params.id);
  await repo.updateSession(params.id, await readBody(request, patchSchema));
  return Response.json({ ok: true });
});

export const DELETE = route<{ id: string }>(async ({ repo, params }) => {
  // Checked before stopping anything: the live registry is not split by owner.
  if (!(await repo.session(params.id))) throw notFound();
  stopRun(params.id);
  await repo.deleteSession(params.id);
  return Response.json({ ok: true });
});
