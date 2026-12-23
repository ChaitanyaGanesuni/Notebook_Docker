"use client";

import { useCallback, useEffect, useState } from "react";
import type { Deliverable, Report, Task } from "@/database/records";
import { DELIVERABLE_GROUPS, DELIVERABLE_TYPES, DELIVERABLES, groupForCategory, type DeliverableGroup, type DeliverableType } from "@/execution/catalog";
import type { Job, JobType } from "@/execution/service";
import { api, describeError, download } from "@/lib/client";
import type { AgentProfile } from "@/lib/types";
import type { SessionView } from "@/server/sessions";
import { Button, Card, Heading, Notice, Sheet } from "../ui";
import { DocumentView } from "./document";
import { Tracker } from "./tracker";

export interface WorkData {
  tasks: Task[];
  deliverables: Deliverable[];
  jobs: Job[];
}

const FORMATS: { format: Report["format"]; label: string; note: string }[] = [
  { format: "pdf", label: "PDF", note: "To read or print" },
  { format: "xlsx", label: "Spreadsheet", note: "Tasks, scores, budget and projections with live formulas" },
  { format: "md", label: "Markdown", note: "To paste into notes" },
  { format: "json", label: "JSON", note: "The complete record" },
];

interface Props {
  view: SessionView;
  agents: Map<string, AgentProfile>;
  /** Kept by the page, so switching tabs does not lose what has been written. */
  data: WorkData;
  setData: (data: WorkData) => void;
  sampleDocuments: DeliverableType[] | null;
}

export function Work({ view, agents, data, setData, sampleDocuments }: Props) {
  const { session } = view;
  const [reading, setReading] = useState<Deliverable | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [saving, setSaving] = useState<string | null>(null);
  const base = `/api/sessions/${session.id}`;

  const refresh = useCallback(async () => setData(await api<WorkData>(`${base}/work`)), [base, setData]);

  const writing = data.jobs.some((j) => j.status === "running");
  useEffect(() => {
    if (!writing) return;
    const timer = setInterval(() => refresh().catch(() => {}), 1500);
    return () => clearInterval(timer);
  }, [writing, refresh]);

  async function attempt(run: () => Promise<unknown>) {
    setError(null);
    try {
      await run();
      await refresh();
    } catch (e) {
      setError(describeError(e));
    }
  }
  const write = (type: JobType) => attempt(() => api(`${base}/work`, { method: "POST", body: { type } }));
  const job = (type: JobType) => data.jobs.find((j) => j.type === type);

  const home = groupForCategory(session.category);
  const groups = sampleDocuments ? [home] : ([home, ...Object.keys(DELIVERABLE_GROUPS).filter((g) => g !== home)] as DeliverableGroup[]);
  const documentsIn = (group: DeliverableGroup) => (sampleDocuments ?? DELIVERABLE_TYPES.filter((t) => DELIVERABLES[t].group === group));
  const written = (type: DeliverableType) => data.deliverables.find((d) => d.type === type);
  const visible = groups.filter((g) => showAll || g === home || documentsIn(g).some((t) => written(t) || job(t)));
  const planJob = job("plan");

  return (
    <div className="space-y-12">
      {error && (
        <Notice tone="error" title={error.message}>
          {error.hint}
        </Notice>
      )}

      <section>
        <Heading note="Tasks with owners, deadlines and approvals.">Execution plan</Heading>
        {planJob?.status === "running" && <Writing job={planJob} name={agents.get("execution_specialist")?.name ?? "The expert"} what="the plan" />}
        {planJob?.status === "failed" && <Failed job={planJob} retry={() => write("plan")} />}
        {data.tasks.length === 0 && !planJob && (
          <Card>
            <p className="prose-line text-soft">No tasks yet. {agents.get("execution_specialist")?.name} can turn the verdict into a dated plan. You can change everything afterwards.</p>
            <Button variant="primary" className="mt-4" onClick={() => write("plan")}>
              Write the plan
            </Button>
          </Card>
        )}
        <Tracker sessionId={session.id} tasks={data.tasks} onChange={refresh} onRewrite={planJob?.status === "running" ? null : () => write("plan")} />
      </section>

      <section>
        <Heading note="Each one is written for this case when you ask for it.">Documents</Heading>
        <div className="space-y-7">
          {visible.map((group) => (
            <div key={group}>
              {visible.length > 1 && <h3 className="mb-2 font-semibold text-soft">{DELIVERABLE_GROUPS[group]}</h3>}
              <ul className="divide-y divide-line rounded-card border border-line bg-panel">
                {documentsIn(group).map((type) => {
                  const spec = DELIVERABLES[type];
                  const done = written(type);
                  const current = job(type);
                  const author = agents.get(spec.author);
                  return (
                    <li key={type} className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                        <div className="min-w-0 flex-1 basis-52">
                          <p className="font-medium">{spec.label}</p>
                          <p className="text-sm text-faint">
                            {author?.name}, {author?.role}
                            {spec.kind !== "document" && ". The app does the sums."}
                          </p>
                        </div>
                        {done && (
                          <Button className="min-h-10" onClick={() => setReading(done)} aria-label={`Open ${spec.label}`}>
                            Open
                          </Button>
                        )}
                        {!current && (
                          <Button variant={done ? "quiet" : "secondary"} className="min-h-10" onClick={() => write(type)} aria-label={`${done ? "Rewrite" : "Write"} ${spec.label}`}>
                            {done ? "Rewrite" : "Write"}
                          </Button>
                        )}
                      </div>
                      {current?.status === "running" && <Writing job={current} name={author?.name ?? "The expert"} what="this" />}
                      {current?.status === "failed" && <Failed job={current} retry={() => write(type)} />}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
        {!sampleDocuments && visible.length < groups.length && (
          <Button variant="quiet" className="mt-3" onClick={() => setShowAll(true)}>
            Show documents for other fields
          </Button>
        )}
      </section>

      <section>
        <Heading note="Includes the verdict, plan and every document written so far.">Export</Heading>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {FORMATS.map(({ format, label, note }) => (
            <li key={format}>
              <button
                type="button"
                disabled={saving !== null}
                onClick={() => {
                  setSaving(format);
                  void attempt(() => download(`${base}/export?format=${format}`)).finally(() => setSaving(null));
                }}
                className="h-full w-full rounded-card border border-line bg-panel p-4 text-left transition-colors hover:border-line-strong disabled:opacity-60"
              >
                <span className="font-semibold">{saving === format ? "Preparing the file" : label}</span>
                <span className="block text-sm text-faint">{note}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <Reader item={reading} author={reading ? (agents.get(reading.content.author)?.name ?? "the council") : ""} onClose={() => setReading(null)} onDelete={(item) => attempt(() => api(`${base}/deliverables/${item.id}`, { method: "DELETE" })).then(() => setReading(null))} />
    </div>
  );
}

function Reader({ item, author, onClose, onDelete }: { item: Deliverable | null; author: string; onClose: () => void; onDelete: (item: Deliverable) => void }) {
  return (
    <Sheet wide open={item !== null} onClose={onClose} title={item?.title ?? ""}>
      {item && (
        <>
          <DocumentView item={item} author={author} />
          <Button variant="danger" className="mt-6" onClick={() => onDelete(item)}>
            Delete this document
          </Button>
        </>
      )}
    </Sheet>
  );
}

/** Shows how much the model has really written, not a made-up percentage. */
function Writing({ job, name, what }: { job: Job; name: string; what: string }) {
  return (
    <p role="status" className="py-2 text-sm text-cyan">
      {job.written === 0 ? `${name} is thinking about ${what}` : `${name} is writing ${what}: ${job.written.toLocaleString("en")} characters so far`}
      <span className="caret" aria-hidden="true" />
    </p>
  );
}

function Failed({ job, retry }: { job: Job; retry: () => void }) {
  return (
    <div className="mt-2">
      <Notice tone="error" title={job.error?.message ?? "This could not be written."} action={<Button onClick={retry}>Try again</Button>}>
        {job.error?.hint}
      </Notice>
    </div>
  );
}
