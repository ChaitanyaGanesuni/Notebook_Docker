import { z } from "zod";
import { readSettings } from "@/lib/settings";
import { modelCatalog } from "@/providers/registry";
import { ApiError, route } from "@/server/http";

const provider = z.enum(["anthropic", "openrouter", "compatible"]);

export const GET = route(
  async ({ request, repo }) => {
    const parsed = provider.safeParse(new URL(request.url).searchParams.get("provider"));
    if (!parsed.success) throw new ApiError(422, "invalid_input", "Choose a provider.");
    const settings = readSettings(await repo.rawSettings());
    return Response.json(await modelCatalog(repo, parsed.data, { compatibleBaseUrl: settings.compatibleBaseUrl }, AbortSignal.timeout(20_000)));
  },
  { perMinute: 30 },
);
