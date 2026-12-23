import type { Metadata } from "next";
import { HistoryScreen } from "@/components/history";
import { pageRepo } from "@/server/page";
import { applyRetention } from "@/server/sessions";

export const metadata: Metadata = { title: "History" };

export default async function HistoryPage() {
  const repo = await pageRepo();
  await applyRetention(repo);
  const [sessions, searches] = await Promise.all([repo.listSessions({ limit: 20 }), repo.researchHistory(100)]);
  return <HistoryScreen initial={sessions} searches={searches} />;
}
