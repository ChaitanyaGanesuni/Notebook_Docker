import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SessionScreen } from "@/components/session/screen";
import { sessionJobs } from "@/execution/service";
import { DEMO_DELIVERABLES } from "@/providers/demo-script";
import { pageRepo } from "@/server/page";
import { sessionView } from "@/server/sessions";

export async function generateMetadata({ params }: PageProps<"/session/[id]">): Promise<Metadata> {
  const session = await (await pageRepo()).session((await params).id);
  return { title: session?.title ?? "Meeting not found" };
}

export default async function SessionPage({ params, searchParams }: PageProps<"/session/[id]">) {
  const { id } = await params;
  const { tab } = await searchParams;
  const repo = await pageRepo();
  const view = await sessionView(repo, id);
  if (!view) notFound();
  const { session } = view;
  const [tasks, deliverables] = await Promise.all([repo.tasks(id), repo.deliverables(id)]);
  return (
    <SessionScreen
      key={id}
      initial={view}
      work={{ tasks, deliverables, jobs: sessionJobs(id).map((job) => ({ ...job })) }}
      sampleDocuments={session.isDemo ? DEMO_DELIVERABLES : null}
      tab={tab === "work" || tab === "record" ? tab : "verdict"}
    />
  );
}
