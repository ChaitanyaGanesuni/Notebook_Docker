import type { Metadata } from "next";
import { AgentRegistry } from "@/agents/registry";
import { SettingsScreen, type SettingsTab } from "@/components/settings/screen";
import { pageRepo } from "@/server/page";
import { settingsView } from "@/server/settings";

export const metadata: Metadata = { title: "Settings" };

const TABS: SettingsTab[] = ["model", "council", "scoring", "research", "limits", "data"];

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const { tab } = await searchParams;
  const repo = await pageRepo();
  const [view, custom, templates] = await Promise.all([settingsView(repo), repo.customAgents(), repo.templates()]);
  return <SettingsScreen initial={view} agents={new AgentRegistry(custom).everyone()} templates={templates} tab={TABS.find((t) => t === tab) ?? "model"} />;
}
