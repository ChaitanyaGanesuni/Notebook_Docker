import { AgentRegistry } from "@/agents/registry";
import { ApiError, notFound, readBody, route } from "@/server/http";
import { customAgentSchema, toDefinition } from "@/server/agents";
import { readSettings } from "@/lib/settings";

export const PUT = route<{ id: string }>(async ({ request, repo, params }) => {
  const input = await readBody(request, customAgentSchema);
  const registry = new AgentRegistry(await repo.customAgents());
  if (!registry.get(params.id)?.custom) throw notFound("expert");
  if (registry.everyone().some((a) => a.id !== params.id && a.name.toLowerCase() === input.name.toLowerCase())) throw new ApiError(409, "name_taken", "Another expert already has that name.");
  const agent = toDefinition(params.id, input);
  await repo.saveCustomAgent(agent);
  return Response.json({ agent });
});

/** An expert who has sat in a meeting is kept, because that meeting's record needs their name. */
export const DELETE = route<{ id: string }>(async ({ repo, params }) => {
  if (!(await repo.customAgents()).some((a) => a.id === params.id)) throw notFound("expert");
  if (await repo.isAgentUsed(params.id)) throw new ApiError(409, "in_use", "This expert took part in a saved meeting. Delete that meeting first.");
  await repo.deleteCustomAgent(params.id);
  const settings = readSettings(await repo.rawSettings());
  if (settings.agentModels[params.id]) {
    delete settings.agentModels[params.id];
    await repo.saveSettings(settings);
  }
  return Response.json({ ok: true });
});
