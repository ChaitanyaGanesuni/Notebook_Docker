import type { Task } from "@/database/records";
import { changeTask } from "@/execution/tasks";
import { newId } from "@/lib/id";
import { ApiError, readBody, route } from "@/server/http";
import { requireSession } from "@/server/sessions";
import { taskFields } from "@/server/tasks";

const schema = taskFields.partial().required({ name: true });

export const POST = route<{ id: string }>(async ({ request, repo, params }) => {
  const fields = await readBody(request, schema);
  await requireSession(repo, params.id);
  const all = await repo.tasks(params.id);
  if (all.length >= 200) throw new ApiError(409, "too_many", "A plan can hold up to 200 tasks.");
  const blank: Task = {
    id: newId("tsk"), position: Math.max(-1, ...all.map((t) => t.position)) + 1, name: fields.name, description: "", priority: "medium", owner: "You",
    status: "todo", deadline: null, dependsOn: [], progress: 0, externalAction: false, approvedAt: null, successCheck: "",
  };
  const change = changeTask(blank, fields, all);
  if (!change.ok) throw new ApiError(409, change.code, change.message);
  await repo.addTask(params.id, change.task);
  return Response.json({ task: change.task }, { status: 201 });
});
