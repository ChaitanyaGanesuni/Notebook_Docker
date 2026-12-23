import { z } from "zod";
import { toJsonSchema } from "@/orchestration/schemas";
import { readSettings } from "@/lib/settings";
import { CouncilError } from "@/providers/errors";
import { parseStructured } from "@/providers/json";
import { resolveProvider, resolveResearch } from "@/providers/registry";
import { readBody, route } from "@/server/http";

export const maxDuration = 60;

const schema = z.object({ target: z.enum(["model", "research"]) });
const reply = z.object({ ready: z.boolean() });

/** Makes one tiny real call, so "it works" means it was tried and not only that a key is present. */
export const POST = route(
  async ({ request, repo }) => {
    const { target } = await readBody(request, schema);
    const settings = readSettings(await repo.rawSettings());
    const startedAt = Date.now();
    const signal = AbortSignal.timeout(45_000);

    if (target === "research") {
      const research = await resolveResearch(repo, settings.research.provider);
      if (!research) throw new CouncilError("bad_request", "Research is turned off.");
      const results = await research.search("current inflation rate", { limit: 2, signal });
      return Response.json({ ok: true, latencyMs: Date.now() - startedAt, detail: `${results.length} results received.` });
    }

    const model = settings.models[settings.provider];
    if (!model) throw new CouncilError("model_not_found", "Choose a model first.");
    const provider = await resolveProvider(repo, settings.provider, { compatibleBaseUrl: settings.compatibleBaseUrl });
    const json = toJsonSchema(reply);
    const result = await provider.stream({
      model,
      system: "You answer a connection test with JSON only.",
      context: "Connection test.",
      prompt: 'Reply with the JSON object {"ready": true}.',
      schema: { name: "connection_test", json },
      maxOutputTokens: 2000,
      effort: "low",
      signal,
      meta: { sessionId: "test", agentId: "test", stage: "execution", round: 0 },
    });
    const parsed = parseStructured(result.text, reply, json);
    return Response.json({
      ok: true,
      latencyMs: Date.now() - startedAt,
      detail: parsed.ok
        ? `${result.servedModel} answered in the required format.`
        : `${result.servedModel} answered, but not in the required format. The council needs structured replies, so choose a stronger model.`,
      structured: parsed.ok,
    });
  },
  { perMinute: 10 },
);
