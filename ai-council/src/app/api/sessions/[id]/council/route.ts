import { z } from "zod";
import { AgentRegistry } from "@/agents/registry";
import { councilProblem } from "@/agents/selection";
import type { CouncilMember } from "@/lib/types";
import { ApiError, readBody, route } from "@/server/http";
import { requireSession } from "@/server/sessions";

const schema = z.object({
  agentIds: z.array(z.string().max(60)).max(12),
  maxDebateRounds: z.number().int().min(2).max(5).optional(),
});

/** Replaces the council. Allowed until the members have started to speak. */
export const PUT = route<{ id: string }>(async ({ request, repo, params }) => {
  const { agentIds, maxDebateRounds } = await readBody(request, schema);
  const session = await requireSession(repo, params.id);
  if (session.isDemo) throw new ApiError(409, "sample_fixed", "The sample meeting has a fixed council. Start your own meeting to choose experts.");
  if (session.status === "running") throw new ApiError(409, "already_running", "Wait until the council has finished this step.");
  if ((await repo.events(session.id)).some((e) => e.type === "analysis")) throw new ApiError(409, "already_convened", "The council has already met, so its members are fixed.");

  const registry = new AgentRegistry(await repo.customAgents());
  const problem = councilProblem(agentIds, new Set(registry.specialists().map((a) => a.id)));
  if (problem) throw new ApiError(422, "invalid_council", problem);

  const current = new Map(session.council.map((m) => [m.agentId, m]));
  const council: CouncilMember[] = agentIds.map((agentId) => current.get(agentId) ?? { agentId, reason: "Added by you.", addedBy: "user" });
  await repo.updateSession(session.id, { council, ...(maxDebateRounds ? { config: { ...session.config, maxDebateRounds } } : {}) });
  return Response.json({ council });
});
