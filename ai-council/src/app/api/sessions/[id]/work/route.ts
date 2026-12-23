import { after } from "next/server";
import { z } from "zod";
import { DELIVERABLE_TYPES } from "@/execution/catalog";
import { sessionJobs, startJob } from "@/execution/service";
import { ApiError, readBody, route } from "@/server/http";
import { requireSession } from "@/server/sessions";

export const maxDuration = 300;

export const GET = route<{ id: string }>(async ({ repo, params }) => {
  const session = await requireSession(repo, params.id);
  // Jobs first: one that finishes in between then shows up in the lists read after it.
  const jobs = sessionJobs(session.id).map((job) => ({ ...job }));
  const [tasks, deliverables] = await Promise.all([repo.tasks(session.id), repo.deliverables(session.id)]);
  return Response.json({ tasks, deliverables, jobs });
});

const schema = z.object({ type: z.enum(["plan", ...DELIVERABLE_TYPES]) });

/** Asks an expert to write the plan or one document. */
export const POST = route<{ id: string }>(
  async ({ request, repo, params }) => {
    const { type } = await readBody(request, schema);
    const session = await requireSession(repo, params.id);
    const job = await startJob(repo, session, type);
    if (!job) throw new ApiError(409, "already_running", "This is already being written.");
    after(() => job.done);
    return Response.json({ ok: true }, { status: 202 });
  },
  { perMinute: 20 },
);
