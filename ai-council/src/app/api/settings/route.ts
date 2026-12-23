import { AgentRegistry } from "@/agents/registry";
import { settingsSchema } from "@/lib/settings";
import { assertAllowedBaseUrl } from "@/providers/registry";
import { ApiError, readBody, route } from "@/server/http";
import { settingsView } from "@/server/settings";

export const GET = route(async ({ repo }) => Response.json(await settingsView(repo)));

export const PUT = route(async ({ request, repo }) => {
  const settings = await readBody(request, settingsSchema);
  if (settings.compatibleBaseUrl) assertAllowedBaseUrl(settings.compatibleBaseUrl);
  const registry = new AgentRegistry(await repo.customAgents());
  const unknown = Object.keys(settings.agentModels).find((id) => !registry.get(id));
  if (unknown) throw new ApiError(422, "invalid_input", `There is no expert called "${unknown}".`);
  await repo.saveSettings(settings);
  return Response.json(await settingsView(repo));
});
