import type { Repository } from "@/database/repository";
import type { ProviderId, ResearchProviderId } from "@/lib/types";
import { BraveResearch, SearxngResearch, TavilyResearch, WikipediaResearch } from "@/research/providers";
import type { ResearchProvider } from "@/research/types";
import { isPrivateAddress } from "@/security/network";
import { decryptSecret } from "@/security/secrets";
import { AnthropicProvider, builtInAnthropicCatalog } from "./anthropic";
import { DemoProvider } from "./demo";
import { CouncilError } from "./errors";
import { CallLimiter, limiterFor } from "./limiter";
import { OpenAiCompatibleProvider } from "./openai-compatible";
import type { LlmProvider, ModelCatalog } from "./types";

export const KEY_NAMES = ["anthropic", "openrouter", "compatible", "tavily", "brave"] as const;
export type KeyName = (typeof KEY_NAMES)[number];

const ENV_KEYS: Record<KeyName, string> = {
  anthropic: "ANTHROPIC_API_KEY",
  openrouter: "OPENROUTER_API_KEY",
  compatible: "COMPATIBLE_API_KEY",
  tavily: "TAVILY_API_KEY",
  brave: "BRAVE_API_KEY",
};

export interface KeyStatus {
  configured: boolean;
  /** "settings" keys are stored encrypted by the app, "environment" keys come from the server. */
  origin: "settings" | "environment" | null;
  hint: string | null;
  /** True when a saved key can no longer be read, for example after APP_SECRET changed. */
  unreadable: boolean;
}

async function readKey(repo: Repository, name: KeyName): Promise<{ key: string | null; status: KeyStatus }> {
  const saved = await repo.secret(name);
  const key = saved ? decryptSecret(saved.ciphertext) : null;
  if (saved && key) return { key, status: { configured: true, origin: "settings", hint: saved.hint, unreadable: false } };
  const env = process.env[ENV_KEYS[name]]?.trim();
  const unreadable = saved !== null;
  if (env) return { key: env, status: { configured: true, origin: "environment", hint: `…${env.slice(-4)}`, unreadable } };
  return { key: null, status: { configured: false, origin: null, hint: null, unreadable } };
}

export async function keyStatuses(repo: Repository): Promise<Record<KeyName, KeyStatus>> {
  const entries = await Promise.all(KEY_NAMES.map(async (name) => [name, (await readKey(repo, name)).status] as const));
  return Object.fromEntries(entries) as Record<KeyName, KeyStatus>;
}

/** An `ant auth login` profile or token the Anthropic SDK can pick up without a key. */
const hasAmbientAnthropic = () => Boolean(process.env.ANTHROPIC_AUTH_TOKEN || process.env.ANTHROPIC_PROFILE);

export function compatibleBaseUrl(settingsUrl: string): string {
  return settingsUrl.trim() || process.env.COMPATIBLE_BASE_URL?.trim() || "";
}

/**
 * Stops the "custom endpoint" setting being used to reach the server's own
 * network. A local model server is still possible, but only the person who
 * runs the server can allow it, through the environment.
 */
export function assertAllowedBaseUrl(value: string): void {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new CouncilError("bad_request", "The custom endpoint is not a valid URL.");
  }
  if (value === process.env.COMPATIBLE_BASE_URL?.trim() || process.env.ALLOW_PRIVATE_ENDPOINTS === "true") return;
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || host === "localhost" || !host.includes(".") || isPrivateAddress(host) || /\.(local|internal|lan)$/.test(host)) {
    throw new CouncilError("bad_request", "A custom endpoint must be a public https address. To use a model on your own network, set COMPATIBLE_BASE_URL or ALLOW_PRIVATE_ENDPOINTS=true on the server.");
  }
}

export interface ResolveOptions {
  compatibleBaseUrl: string;
}

/** Builds the adapter for a provider, or throws a clear error when it is not set up. */
export async function resolveProvider(repo: Repository, id: ProviderId, options: ResolveOptions): Promise<LlmProvider> {
  if (id === "demo") return new DemoProvider();
  if (id === "anthropic") {
    const { key } = await readKey(repo, "anthropic");
    if (!key && !hasAmbientAnthropic()) throw new CouncilError("missing_credentials", "No Anthropic API key is set up.");
    return new AnthropicProvider({ apiKey: key ?? undefined });
  }
  if (id === "openrouter") {
    const { key } = await readKey(repo, "openrouter");
    if (!key) throw new CouncilError("missing_credentials", "No OpenRouter API key is set up.");
    return new OpenAiCompatibleProvider("openrouter", { baseURL: openRouterUrl(), apiKey: key });
  }
  const baseURL = compatibleBaseUrl(options.compatibleBaseUrl);
  if (!baseURL) throw new CouncilError("missing_credentials", "No custom endpoint address is set up.");
  assertAllowedBaseUrl(baseURL);
  const { key, status } = await readKey(repo, "compatible");
  // The server's own key only ever goes to the server's own endpoint. Otherwise
  // anyone allowed to change settings could point it at a host that collects it.
  const mayUse = status.origin !== "environment" || baseURL === process.env.COMPATIBLE_BASE_URL?.trim();
  // Local servers such as Ollama need no key. A hosted one will answer 401 if it does.
  return new OpenAiCompatibleProvider("compatible", { baseURL, apiKey: (mayUse && key) || undefined });
}

const openRouterUrl = () => process.env.OPENROUTER_BASE_URL ?? "https://openrouter.ai/api/v1";

export function providerLimiter(ownerId: string, id: ProviderId, model: string): CallLimiter {
  if (id === "demo") return new CallLimiter(8, 10_000);
  // Free OpenRouter models are commonly capped near 20 requests a minute.
  const slow = id === "openrouter" && model.endsWith(":free");
  return limiterFor(`${ownerId}:${id}:${slow ? "free" : "paid"}`, slow ? { concurrent: 3, perMinute: 18 } : { concurrent: 7, perMinute: 60 });
}

/** Model list for the picker. Anthropic's and OpenRouter's can be shown before a key exists. */
export async function modelCatalog(repo: Repository, id: Exclude<ProviderId, "demo">, options: ResolveOptions, signal?: AbortSignal): Promise<ModelCatalog> {
  if (id === "anthropic") {
    try {
      return await (await resolveProvider(repo, id, options)).listModels(signal);
    } catch (error) {
      if (error instanceof CouncilError && error.kind === "missing_credentials") return builtInAnthropicCatalog();
      throw error;
    }
  }
  if (id === "openrouter") {
    const { key } = await readKey(repo, "openrouter");
    return new OpenAiCompatibleProvider("openrouter", { baseURL: openRouterUrl(), apiKey: key ?? undefined }).listModels(signal);
  }
  return (await resolveProvider(repo, id, options)).listModels(signal);
}

export async function resolveResearch(repo: Repository, id: ResearchProviderId): Promise<ResearchProvider | null> {
  switch (id) {
    case "none":
      return null;
    case "wikipedia":
      return new WikipediaResearch();
    case "searxng": {
      const url = process.env.SEARXNG_URL?.trim();
      if (!url) throw new CouncilError("missing_credentials", "SearXNG research needs SEARXNG_URL set on the server.");
      return new SearxngResearch(url);
    }
    case "tavily":
    case "brave": {
      const { key } = await readKey(repo, id);
      if (!key) throw new CouncilError("missing_credentials", `No ${id === "tavily" ? "Tavily" : "Brave Search"} API key is set up. Add one, or turn research off in Settings.`);
      return id === "tavily" ? new TavilyResearch(key) : new BraveResearch(key);
    }
  }
}
