import { z } from "zod";
import { AgentRegistry } from "@/agents/registry";
import { councilProblem } from "@/agents/selection";
import { ApiError, readBody, route } from "@/server/http";

export const GET = route(async ({ repo }) => Response.json({ templates: await repo.templates() }));

const schema = z.object({
  name: z.string().trim().min(2, "Give the template a name.").max(60),
  agentIds: z.array(z.string().max(60)).max(12),
  maxDebateRounds: z.number().int().min(2).max(5),
});

export const POST = route(async ({ request, repo }) => {
  const { name, ...data } = await readBody(request, schema);
  const registry = new AgentRegistry(await repo.customAgents());
  const problem = councilProblem(data.agentIds, new Set(registry.specialists().map((a) => a.id)));
  if (problem) throw new ApiError(422, "invalid_council", problem);
  if ((await repo.templates()).length >= 50) throw new ApiError(409, "too_many", "You can keep up to 50 templates.");
  return Response.json({ template: await repo.addTemplate(name, data) }, { status: 201 });
});
