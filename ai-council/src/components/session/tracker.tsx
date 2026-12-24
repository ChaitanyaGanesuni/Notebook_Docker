"use client";

import { useState } from "react";
import { TASK_PRIORITIES, TASK_STATUSES, type Task } from "@/database/records";
import { blockers, type TaskPatch } from "@/execution/tasks";
import { api, describeError, RequestError } from "@/lib/client";
import { plural, shortDate } from "@/lib/format";
import { Button, Field, Notice, Sheet } from "../ui";

const STATUS_LABEL: Record<Task["status"], string> = { todo: "To do", in_progress: "In progress", blocked: "Blocked", done: "Done" };
const PRIORITY_LABEL: Record<Task["priority"], string> = { critical: "Critical", high: "High", medium: "Medium", low: "Low" };
const PRIORITY_TONE: Record<Task["priority"], string> = { critical: "text-reject", high: "text-accent", medium: "text-soft", low: "text-faint" };

interface Props {
  sessionId: string;
  tasks: Task[];
  onChange: () => Promise<void>;
  onRewrite: (() => void) | null;
}

export function Tracker({ sessionId, tasks, onChange, onRewrite }: Props) {
  const [editing, setEditing] = useState<Task | "new" | null>(null);
  const [approving, setApproving] = useState<{ task: Task; then: TaskPatch } | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [hideDone, setHideDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const base = `/api/sessions/${sessionId}/tasks`;

  async function change(task: Task, patch: TaskPatch) {
    setError(null);
    try {
      await api(`${base}/${task.id}`, { method: "PATCH", body: patch });
      await onChange();
    } catch (e) {
      if (e instanceof RequestError && e.code === "needs_approval") setApproving({ task, then: patch });
      else setError(describeError(e).message);
    }
  }

  const done = tasks.filter((t) => t.status === "done").length;
  const overall = tasks.length ? Math.round(tasks.reduce((s, t) => s + t.progress, 0) / tasks.length) : 0;

  return (
    <div>
      {tasks.length > 0 && (
        <>
          <div className="mb-4">
            <div className="flex items-baseline justify-between text-sm text-soft">
              <span>
                {done} of {plural(tasks.length, "task")} done
              </span>
              <span className="tabular-nums">{overall}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Plan progress" aria-valuenow={overall} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-approve transition-[width] duration-500" style={{ width: `${overall}%` }} />
            </div>
          </div>
          <ul className="space-y-2">
            {tasks
              .filter((t) => !hideDone || t.status !== "done")
              .map((task) => {
                const waiting = blockers(task, tasks);
                const late = task.deadline !== null && task.deadline < today && task.status !== "done";
                return (
                  <li key={task.id} className="rounded-card border border-line bg-panel">
                    <details className="group">
                      <summary className="flex min-h-14 list-none items-center gap-3 px-4 py-3">
                        <span className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${task.status === "done" ? "border-approve bg-approve text-night" : task.status === "in_progress" ? "border-link" : task.status === "blocked" ? "border-reject" : "border-line-strong"}`}>
                          {task.status === "done" && (
                            <svg viewBox="0 0 12 12" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                              <path d="m2.5 6.5 2.5 2.5 4.5-6" />
                            </svg>
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className={`block font-medium ${task.status === "done" ? "text-faint line-through" : ""}`}>{task.name}</span>
                          <span className="block text-sm text-faint">
                            {STATUS_LABEL[task.status]}, <span className={PRIORITY_TONE[task.priority]}>{PRIORITY_LABEL[task.priority].toLowerCase()} priority</span>, {task.owner}
                            {task.deadline && (
                              <>
                                , <span className={late ? "font-semibold text-reject" : ""}>{late ? `was due ${shortDate(task.deadline)}` : `due ${shortDate(task.deadline)}`}</span>
                              </>
                            )}
                          </span>
                          {task.externalAction && !task.approvedAt && <span className="block text-sm text-accent">Needs your approval</span>}
                        </span>
                        <span className="text-sm tabular-nums text-soft">{task.progress}%</span>
                      </summary>
                      <div className="space-y-4 border-t border-line px-4 py-4">
                        {task.description && <p className="prose-line text-soft">{task.description}</p>}
                        {task.successCheck && (
                          <p className="prose-line">
                            <span className="font-semibold">Finished when:</span> {task.successCheck}
                          </p>
                        )}
                        {waiting.length > 0 && (
                          <p className="text-sm text-accent">
                            Waits for: {waiting.map((w) => w.name).join("; ")}
                          </p>
                        )}
                        {task.externalAction && (
                          <p className="prose-line text-sm text-soft">
                            {task.approvedAt ? `You approved this on ${shortDate(task.approvedAt)}. ` : "This spends money, contacts people or changes something live. "}
                            AI Council never does it for you.
                          </p>
                        )}
                        <div className="grid gap-4 sm:grid-cols-2">
                          <Field label="Status">
                            {({ id }) => (
                              <select id={id} value={task.status} onChange={(e) => change(task, { status: e.target.value as Task["status"] })} className="field">
                                {TASK_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {STATUS_LABEL[s]}
                                  </option>
                                ))}
                              </select>
                            )}
                          </Field>
                          <ProgressField key={task.progress} task={task} onSave={(progress) => change(task, { progress })} />
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {task.externalAction && !task.approvedAt && (
                            <Button variant="primary" onClick={() => setApproving({ task, then: {} })}>
                              Review and approve
                            </Button>
                          )}
                          {task.externalAction && task.approvedAt && task.status !== "done" && task.status !== "in_progress" && <Button onClick={() => change(task, { approved: false })}>Withdraw approval</Button>}
                          <Button onClick={() => setEditing(task)}>Edit</Button>
                        </div>
                      </div>
                    </details>
                  </li>
                );
              })}
          </ul>
        </>
      )}
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <Button onClick={() => setEditing("new")}>Add a task</Button>
        {done > 0 && (
          <Button variant="quiet" onClick={() => setHideDone(!hideDone)}>
            {hideDone ? "Show finished tasks" : "Hide finished tasks"}
          </Button>
        )}
        {tasks.length > 0 && onRewrite && (
          <Button variant="quiet" onClick={() => setReplacing(true)}>
            Write a new plan
          </Button>
        )}
      </div>

      <Sheet open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "Add a task" : "Edit task"}>
        {editing && (
          <TaskForm
            task={editing === "new" ? null : editing}
            others={tasks.filter((t) => editing === "new" || t.id !== editing.id)}
            save={async (fields) => {
              if (editing === "new") await api(base, { method: "POST", body: fields });
              else await api(`${base}/${editing.id}`, { method: "PATCH", body: fields });
              await onChange();
              setEditing(null);
            }}
            remove={
              editing === "new"
                ? null
                : async () => {
                    await api(`${base}/${editing.id}`, { method: "DELETE" });
                    await onChange();
                    setEditing(null);
                  }
            }
          />
        )}
      </Sheet>

      <Sheet open={approving !== null} onClose={() => setApproving(null)} title="Approve this task?">
        {approving && (
          <>
            <p className="font-semibold">{approving.task.name}</p>
            <p className="mt-1 text-soft">{approving.task.description}</p>
            <p className="mt-3 text-soft">It spends money, contacts people or changes something live. Approving only marks it as ready. You carry it out yourself.</p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Button
                variant="primary"
                onClick={async () => {
                  const { task, then } = approving;
                  setApproving(null);
                  await change(task, { ...then, approved: true });
                }}
              >
                I approve this
              </Button>
              <Button onClick={() => setApproving(null)}>Not yet</Button>
            </div>
          </>
        )}
      </Sheet>

      <Sheet open={replacing} onClose={() => setReplacing(false)} title="Replace this plan?">
        <p className="text-soft">A new plan replaces all {tasks.length} tasks, including your changes and progress.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button
            variant="danger"
            onClick={() => {
              setReplacing(false);
              onRewrite?.();
            }}
          >
            Replace the plan
          </Button>
          <Button onClick={() => setReplacing(false)}>Keep this plan</Button>
        </div>
      </Sheet>
    </div>
  );
}

/** Saves when the finger lifts, not on every step of the slider. */
function ProgressField({ task, onSave }: { task: Task; onSave: (progress: number) => void }) {
  const [value, setValue] = useState(task.progress);
  const commit = () => value !== task.progress && onSave(value);
  return (
    <Field label={`Progress: ${value}%`}>
      {({ id }) => <input id={id} type="range" min={0} max={100} step={5} value={value} onChange={(e) => setValue(Number(e.target.value))} onPointerUp={commit} onKeyUp={commit} onBlur={commit} className="h-11 w-full accent-accent" />}
    </Field>
  );
}

function TaskForm({ task, others, save, remove }: { task: Task | null; others: Task[]; save: (fields: Partial<Task>) => Promise<void>; remove: (() => Promise<void>) | null }) {
  const [form, setForm] = useState({
    name: task?.name ?? "",
    description: task?.description ?? "",
    priority: task?.priority ?? "medium",
    owner: task?.owner ?? "You",
    deadline: task?.deadline ?? "",
    dependsOn: task?.dependsOn ?? [],
    externalAction: task?.externalAction ?? false,
    successCheck: task?.successCheck ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(describeError(e).message);
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => save({ ...form, priority: form.priority as Task["priority"], deadline: form.deadline || null }));
      }}
    >
      <Field label="Task">{({ id }) => <input id={id} required maxLength={140} value={form.name} onChange={(e) => set({ name: e.target.value })} className="field" />}</Field>
      <Field label="Details">{({ id }) => <textarea id={id} rows={3} maxLength={1000} value={form.description} onChange={(e) => set({ description: e.target.value })} className="field" />}</Field>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Owner">{({ id }) => <input id={id} required maxLength={60} value={form.owner} onChange={(e) => set({ owner: e.target.value })} className="field" />}</Field>
        <Field label="Priority">
          {({ id }) => (
            <select id={id} value={form.priority} onChange={(e) => set({ priority: e.target.value as Task["priority"] })} className="field">
              {TASK_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      <Field label="Deadline">{({ id }) => <input id={id} type="date" value={form.deadline} onChange={(e) => set({ deadline: e.target.value })} className="field" />}</Field>
      <Field label="Finished when">{({ id }) => <input id={id} maxLength={300} value={form.successCheck} onChange={(e) => set({ successCheck: e.target.value })} className="field" />}</Field>
      {others.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 font-medium">Waits for</legend>
          <div className="max-h-44 space-y-0.5 overflow-y-auto rounded-[10px] border border-line-strong bg-sunk p-2">
            {others.map((o) => (
              <label key={o.id} className="flex min-h-10 items-center gap-3 rounded px-1.5">
                <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={form.dependsOn.includes(o.id)} onChange={(e) => set({ dependsOn: e.target.checked ? [...form.dependsOn, o.id] : form.dependsOn.filter((d) => d !== o.id) })} />
                <span className="text-sm">{o.name}</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-accent" checked={form.externalAction} onChange={(e) => set({ externalAction: e.target.checked })} />
        <span>
          Needs approval first
          <span className="block text-sm text-faint">It spends money, contacts people or changes something live.</span>
        </span>
      </label>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" busy={busy}>
          Save task
        </Button>
        {remove && (
          <Button variant="danger" busy={busy} onClick={() => run(remove)}>
            Delete task
          </Button>
        )}
      </div>
    </form>
  );
}
