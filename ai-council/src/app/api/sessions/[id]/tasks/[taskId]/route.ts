import { z } from "zod";
import { changeTask } from "@/execution/tasks";
import { ApiError, notFound, readBody, route } from "@/server/http";
import { requireSession } from "@/server/sessions";
import { taskFields } from "@/server/tasks";

const schema = taskFields.partial().extend({ approved: z.boolean().optional() });
type Params = { id: string; taskId: string };

export const PATCH = route<Params>(async ({ request, repo, params }) => {
  const patch = await readBody(request, schema);
  await requireSession(repo, params.id);
  const all = await repo.tasks(params.id);
  const task = all.find((t) => t.id === params.taskId);
  if (!task) throw notFound("task");
  const change = changeTask(task, patch, all);
  if (!change.ok) throw new ApiError(409, change.code, change.message);
  await repo.updateTask(params.id, change.task);
  return Response.json({ task: change.task });
});

export const DELETE = route<Params>(async ({ repo, params }) => {
  await requireSession(repo, params.id);
  if (!(await repo.deleteTask(params.id, params.taskId))) throw notFound("task");
  return Response.json({ ok: true });
});
