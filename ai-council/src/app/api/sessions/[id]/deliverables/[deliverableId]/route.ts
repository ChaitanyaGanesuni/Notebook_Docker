import { notFound, route } from "@/server/http";
import { requireSession } from "@/server/sessions";

export const DELETE = route<{ id: string; deliverableId: string }>(async ({ repo, params }) => {
  await requireSession(repo, params.id);
  if (!(await repo.deleteDeliverable(params.id, params.deliverableId))) throw notFound("document");
  return Response.json({ ok: true });
});
