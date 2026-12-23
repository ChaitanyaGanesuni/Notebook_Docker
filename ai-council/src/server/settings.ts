import type { Repository } from "@/database/repository";
import { readSettings, type Settings } from "@/lib/settings";
import type { ProviderId, ResearchProviderId } from "@/lib/types";
import { compatibleBaseUrl, keyStatuses, type KeyName, type KeyStatus } from "@/providers/registry";
import { authRequired } from "@/security/auth";

export interface SettingsView {
  settings: Settings;
  keys: Record<KeyName, KeyStatus>;
  server: {
    passcode: boolean;
    database: "sqlite" | "postgres";
    compatibleUrlFromEnv: string | null;
    searxng: boolean;
    anthropicLogin: boolean;
  };
}

export async function settingsView(repo: Repository): Promise<SettingsView> {
  return {
    settings: readSettings(await repo.rawSettings()),
    keys: await keyStatuses(repo),
    server: {
      passcode: authRequired(),
      database: process.env.DATABASE_URL ? "postgres" : "sqlite",
      compatibleUrlFromEnv: process.env.COMPATIBLE_BASE_URL?.trim() || null,
      searxng: Boolean(process.env.SEARXNG_URL?.trim()),
      anthropicLogin: Boolean(process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE),
    },
  };
}

/** What still has to be set up before a real meeting can start, in the person's words. Null when ready. */
export function setupProblem({ settings, keys, server }: SettingsView): string | null {
  const missing = (provider: ProviderId): string | null => {
    if (provider === "anthropic") return keys.anthropic.configured || server.anthropicLogin ? null : "Add an Anthropic API key.";
    if (provider === "openrouter") return keys.openrouter.configured ? null : "Add an OpenRouter API key.";
    return compatibleBaseUrl(settings.compatibleBaseUrl) ? null : "Add the address of your custom endpoint.";
  };
  const problem = missing(settings.provider);
  if (problem) return problem;
  if (!settings.models[settings.provider]) return "Choose a model.";
  for (const choice of Object.values(settings.agentModels)) {
    const other = missing(choice.provider);
    if (other) return `${other} One of your experts uses it.`;
  }
  const research: Record<ResearchProviderId, boolean> = {
    none: true,
    wikipedia: true,
    searxng: server.searxng,
    tavily: keys.tavily.configured,
    brave: keys.brave.configured,
  };
  return research[settings.research.provider] ? null : "Add a key for web research, or turn research off.";
}
