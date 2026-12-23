import type { Metadata } from "next";
import { NewMeeting } from "@/components/new-meeting";
import { pageRepo } from "@/server/page";
import { setupProblem, settingsView } from "@/server/settings";

export const metadata: Metadata = { title: "New meeting" };

const PROVIDERS = { anthropic: "Anthropic", openrouter: "OpenRouter", compatible: "your custom endpoint" } as const;
const RESEARCH = { none: null, tavily: "Tavily", brave: "Brave Search", searxng: "your SearXNG server", wikipedia: "Wikipedia" } as const;

export default async function NewPage({ searchParams }: PageProps<"/new">) {
  const { from, template } = await searchParams;
  const repo = await pageRepo();
  const [view, templates, source] = await Promise.all([settingsView(repo), repo.templates(), typeof from === "string" ? repo.session(from) : null]);
  const { settings } = view;
  const main = { provider: settings.provider, model: settings.models[settings.provider] };
  const models = [main, ...Object.values(settings.agentModels)].map((m) => `${PROVIDERS[m.provider as keyof typeof PROVIDERS]} (${m.model})`);
  // Answers belong to the earlier meeting's follow-up questions, so they are not carried over.
  const { answers: _answers, ...intake } = source?.intake ?? {};
  return (
    <NewMeeting
      initial={source ? intake : null}
      templates={templates}
      templateId={templates.find((t) => t.id === template)?.id ?? ""}
      setup={setupProblem(view)}
      sentTo={{ models: [...new Set(models)], research: RESEARCH[settings.research.provider] }}
    />
  );
}
