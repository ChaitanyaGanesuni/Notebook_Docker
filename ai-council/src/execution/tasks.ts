import type { Task } from "@/database/records";
import type { PlanOutput } from "./schemas";

export function addDays(date: string, days: number): string {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
}

/**
 * Turns a model's plan into dated tasks. Unknown and circular dependencies are
 * dropped, and no task is due before something it waits for.
 */
export function buildTasks(plan: PlanOutput, startDate: string, makeId: () => string): Task[] {
  const unique = new Map<string, PlanOutput["tasks"][number]>();
  for (const task of plan.tasks) if (!unique.has(task.key)) unique.set(task.key, task);

  const ids = new Map([...unique.keys()].map((key) => [key, makeId()]));
  const accepted = new Map<string, string[]>();
  const reaches = (from: string, to: string): boolean => from === to || (accepted.get(from) ?? []).some((next) => reaches(next, to));
  for (const [key, task] of unique) {
    accepted.set(key, []);
    for (const dep of new Set(task.depends_on)) {
      if (unique.has(dep) && !reaches(dep, key)) accepted.get(key)!.push(dep);
    }
  }

  const due = new Map<string, number>();
  const dueDay = (key: string): number => {
    if (!due.has(key)) due.set(key, Math.max(unique.get(key)!.due_in_days, ...accepted.get(key)!.map(dueDay)));
    return due.get(key)!;
  };
  const depth = (key: string): number => 1 + Math.max(0, ...accepted.get(key)!.map(depth));

  return [...unique.entries()]
    .sort(([a], [b]) => dueDay(a) - dueDay(b) || depth(a) - depth(b))
    .map(([key, task], position) => ({
      id: ids.get(key)!,
      position,
      name: task.name,
      description: task.description,
      priority: task.priority,
      owner: task.owner,
      status: "todo" as const,
      deadline: addDays(startDate, dueDay(key)),
      dependsOn: accepted.get(key)!.map((dep) => ids.get(dep)!),
      progress: 0,
      externalAction: task.external_action,
      approvedAt: null,
      successCheck: task.success_check,
    }));
}

export type TaskPatch = Partial<Omit<Task, "id" | "position" | "approvedAt">> & { approved?: boolean };
export type TaskChange = { ok: true; task: Task } | { ok: false; code: "needs_approval" | "circular" | "unknown_dependency"; message: string };

/**
 * The only way a task may change. Keeps status and progress in step, refuses
 * circular dependencies, and refuses to start an external action that the
 * person has not approved.
 */
export function changeTask(task: Task, patch: TaskPatch, all: Task[]): TaskChange {
  const { approved, ...fields } = patch;
  const next: Task = { ...task, ...fields };
  if (approved !== undefined) next.approvedAt = approved ? new Date().toISOString() : null;

  if (fields.status !== undefined && fields.status !== task.status) {
    if (fields.status === "done") next.progress = 100;
    else if (fields.status === "todo") next.progress = 0;
    else if (next.progress === 100) next.progress = 90;
  } else if (fields.progress !== undefined) {
    if (fields.progress === 100) next.status = "done";
    else if (task.status === "done" || (task.status === "todo" && fields.progress > 0)) next.status = "in_progress";
  }

  if (next.externalAction && !next.approvedAt && (next.status === "in_progress" || next.status === "done")) {
    return {
      ok: false,
      code: "needs_approval",
      message: "This task spends money, contacts people or changes something live. Approve it before it starts.",
    };
  }

  if (fields.dependsOn) {
    const byId = new Map(all.map((t) => [t.id, t.id === task.id ? next : t]));
    byId.set(next.id, next);
    if (fields.dependsOn.some((id) => !byId.has(id))) return { ok: false, code: "unknown_dependency", message: "That dependency no longer exists." };
    const seen = new Set<string>();
    const visit = (id: string): boolean =>
      (byId.get(id)?.dependsOn ?? []).some((dep) => dep === next.id || (!seen.has(dep) && (seen.add(dep), visit(dep))));
    if (visit(next.id)) return { ok: false, code: "circular", message: "Those tasks would wait for each other forever." };
  }
  return { ok: true, task: next };
}

/** Tasks that must finish before this one, and have not. */
export function blockers(task: Task, all: Task[]): Task[] {
  return all.filter((t) => task.dependsOn.includes(t.id) && t.status !== "done");
}
