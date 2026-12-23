import { notFound, route } from "@/server/http";

export const DELETE = route<{ id: string }>(async ({ repo, params }) => {
  if (!(await repo.deleteTemplate(params.id))) throw notFound("template");
  return Response.json({ ok: true });
});
