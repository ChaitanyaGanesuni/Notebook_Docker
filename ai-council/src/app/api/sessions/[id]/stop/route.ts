import { stopRun } from "@/orchestration/runner";
import { ApiError, route } from "@/server/http";
import { requireSession } from "@/server/sessions";

export const POST = route<{ id: string }>(async ({ repo, params }) => {
  const session = await requireSession(repo, params.id);
  if (!stopRun(session.id) && session.status === "running") {
    throw new ApiError(409, "other_server", "This meeting runs on another server and cannot be stopped from here.");
  }
  return Response.json({ ok: true });
});
