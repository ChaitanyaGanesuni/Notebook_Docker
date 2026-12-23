import { AgentRegistry } from "@/agents/registry";
import { ApiError, readBody, route } from "@/server/http";
import { customAgentSchema, toDefinition } from "@/server/agents";
import { newId } from "@/lib/id";

export const GET = route(async ({ repo }) => Response.json({ agents: new AgentRegistry(await repo.customAgents()).everyone() }));

export const POST = route(async ({ request, repo }) => {
  const input = await readBody(request, customAgentSchema);
  const registry = new AgentRegistry(await repo.customAgents());
  if (registry.everyone().filter((a) => a.custom).length >= 20) throw new ApiError(409, "too_many", "You can keep up to 20 experts of your own.");
  if (registry.everyone().some((a) => a.name.toLowerCase() === input.name.toLowerCase())) throw new ApiError(409, "name_taken", "Another expert already has that name.");
  const agent = toDefinition(newId("agent"), input);
  await repo.saveCustomAgent(agent);
  return Response.json({ agent }, { status: 201 });
});
