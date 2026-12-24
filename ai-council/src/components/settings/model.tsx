"use client";

import { Field, Notice } from "../ui";
import { KeyField } from "./key-field";
import { ModelPicker, type RealProvider } from "./model-picker";
import type { SectionProps } from "./screen";
import { TestButton } from "./test-button";

export const PROVIDER_NAMES: Record<RealProvider, string> = { anthropic: "Anthropic", openrouter: "OpenRouter", compatible: "Custom" };

const PROVIDERS: { id: RealProvider; note: string }[] = [
  { id: "anthropic", note: "Claude models, billed per use" },
  { id: "openrouter", note: "Many models with one key, some listed at $0" },
  { id: "compatible", note: "Any OpenAI-style endpoint, such as Ollama" },
];

export const EFFORTS = [
  { id: "low", label: "Low: fastest and cheapest" },
  { id: "medium", label: "Medium: a good balance" },
  { id: "high", label: "High: more careful" },
  { id: "xhigh", label: "Very high: hard problems" },
  { id: "max", label: "Maximum: slowest and most expensive" },
] as const;

export function ModelSection({ view, draft, set, applied, save, dirty }: SectionProps) {
  const { provider } = draft;
  return (
    <>
      <fieldset>
        <legend className="mb-2 font-medium">Provider</legend>
        <div className="grid gap-2 sm:grid-cols-3">
          {PROVIDERS.map((p) => (
            <label key={p.id} className={`rounded-card border p-3.5 has-focus-visible:outline-2 has-focus-visible:outline-link ${provider === p.id ? "border-accent bg-accent/10" : "border-line-strong"}`}>
              <input type="radio" name="provider" className="sr-only" checked={provider === p.id} onChange={() => set({ provider: p.id })} />
              <span className="block font-semibold">{PROVIDER_NAMES[p.id]}</span>
              <span className="block text-sm text-soft">{p.note}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {provider === "anthropic" && (
        <>
          <KeyField name="anthropic" label="Anthropic API key" view={view} applied={applied} hint={view.server.anthropicLogin ? "The server is signed in to Anthropic, so no key is needed." : "Create one at platform.claude.com under API keys."} />
          <Notice title="A Claude subscription does not include API use">Claude Pro, Max and Claude Code plans pay for the Claude apps. This app calls the API, which is billed separately through a Claude Console account with its own credits.</Notice>
        </>
      )}
      {provider === "openrouter" && (
        <>
          <KeyField name="openrouter" label="OpenRouter API key" view={view} applied={applied} hint="Create one at openrouter.ai under Keys." />
          <Notice title="Models listed at $0 have tight limits">They allow few requests a minute and a day, may be slow or disappear, and some providers may keep or train on what you send. One meeting can need 20 to 40 requests. Check the current terms on openrouter.ai before you send anything private.</Notice>
        </>
      )}
      {provider === "compatible" && (
        <>
          <Field label="Endpoint address" hint={view.server.compatibleUrlFromEnv ? `Leave empty to use ${view.server.compatibleUrlFromEnv}, set on the server.` : "Must be a public https address ending in /v1. To use a model on your own network, set COMPATIBLE_BASE_URL on the server."}>
            {({ id, describedBy }) => <input id={id} type="url" inputMode="url" aria-describedby={describedBy} value={draft.compatibleBaseUrl} onChange={(e) => set({ compatibleBaseUrl: e.target.value })} className="field" />}
          </Field>
          <KeyField name="compatible" label="API key" view={view} applied={applied} hint="Leave empty if the endpoint needs no key." />
        </>
      )}

      <ModelPicker key={provider} provider={provider} value={draft.models[provider]} onChange={(model) => set({ models: { ...draft.models, [provider]: model } })} refreshKey={`${view.keys[provider].hint}|${view.settings.compatibleBaseUrl}`} />

      <Field label="Effort" hint="How long the model thinks before it speaks. Models without this setting ignore it.">
        {({ id, describedBy }) => (
          <select id={id} aria-describedby={describedBy} value={draft.effort} onChange={(e) => set({ effort: e.target.value as typeof draft.effort })} className="field">
            {EFFORTS.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>
        )}
      </Field>

      <TestButton target="model" label="Test the connection" before={async () => !dirty || save()} />
    </>
  );
}
