import { z } from "zod";
import { DEFAULT_CRITERIA } from "@/scoring";
import type { SessionConfig } from "./types";

const providerId = z.enum(["anthropic", "openrouter", "compatible"]);
const modelId = z.string().trim().max(200);

export const criterionSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9_]{0,30}$/, "Use lower-case letters, digits and underscores."),
  label: z.string().trim().min(1).max(40),
  guide: z.string().trim().min(1).max(200),
  weight: z.number().min(0).max(5),
});

export const settingsSchema = z.object({
  provider: providerId.default("anthropic"),
  models: z
    .object({ anthropic: modelId, openrouter: modelId, compatible: modelId })
    .default({ anthropic: "claude-opus-5-6", openrouter: "", compatible: "" }),
  compatibleBaseUrl: z.string().trim().max(300).default(""),
  effort: z.enum(["low", "medium", "high", "xhigh", "max"]).default("medium"),
  agentModels: z.record(z.string(), z.object({ provider: providerId, model: modelId.min(1) })).default({}),
  councilSize: z.union([z.literal("auto"), z.number().int().min(3).max(7)]).default("auto"),
  maxDebateRounds: z.number().int().min(2).max(5).default(2),
  criteria: z
    .array(criterionSchema)
    .min(2)
    .max(10)
    .refine((list) => new Set(list.map((c) => c.id)).size === list.length, "Each criterion needs its own id.")
    .refine((list) => list.some((c) => c.weight > 0), "At least one criterion needs a weight above zero.")
    .default(DEFAULT_CRITERIA),
  research: z
    .object({
      provider: z.enum(["none", "tavily", "brave", "searxng", "wikipedia"]),
      maxQueries: z.number().int().min(1).max(6),
      maxSources: z.number().int().min(2).max(20),
      followUps: z.boolean(),
    })
    .default({ provider: "none", maxQueries: 4, maxSources: 10, followUps: true }),
  limits: z
    .object({
      maxTotalTokens: z.number().int().min(20_000).max(5_000_000),
      maxCostUsd: z.number().min(0.01).max(500).nullable(),
      maxCalls: z.number().int().min(15).max(200),
      maxOutputTokensPerCall: z.number().int().min(1500).max(64_000),
      callTimeoutSeconds: z.number().int().min(15).max(600),
    })
    .default({ maxTotalTokens: 600_000, maxCostUsd: 5, maxCalls: 60, maxOutputTokensPerCall: 12_000, callTimeoutSeconds: 180 }),
  privacy: z
    .object({ retentionDays: z.number().int().min(0).max(3650), warnSensitive: z.boolean() })
    .default({ retentionDays: 0, warnSensitive: true }),
  exports: z
    .object({ includeTranscript: z.boolean(), includeSources: z.boolean(), pageSize: z.enum(["A4", "LETTER"]) })
    .default({ includeTranscript: true, includeSources: true, pageSize: "A4" }),
});
export type Settings = z.infer<typeof settingsSchema>;

/** Reads stored settings. Anything missing or no longer valid falls back to its default. */
export function readSettings(raw: unknown): Settings {
  const parsed = settingsSchema.safeParse(raw ?? {});
  if (parsed.success) return parsed.data;
  const kept: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(settingsSchema.shape)) {
    const value = field.safeParse((raw as Record<string, unknown> | null)?.[key]);
    if (value.success) kept[key] = value.data;
  }
  return settingsSchema.parse(kept);
}

/** Settings are copied into each session, so later changes never alter a past meeting. */
export function sessionConfig(settings: Settings, overrides: { maxDebateRounds?: number; presetCouncil?: string[] } = {}): SessionConfig {
  return {
    provider: settings.provider,
    model: settings.models[settings.provider],
    effort: settings.effort,
    maxDebateRounds: overrides.maxDebateRounds ?? settings.maxDebateRounds,
    criteria: settings.criteria,
    agentModels: settings.agentModels,
    presetCouncil: overrides.presetCouncil ?? null,
    research: settings.research,
    limits: settings.limits,
  };
}
