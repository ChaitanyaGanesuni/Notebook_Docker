import { AgentRegistry } from "@/agents/registry";
import type { CouncilEvent, Deliverable, SessionRecord, Task } from "@/database/records";
import type { Repository } from "@/database/repository";
import type { Settings } from "@/lib/settings";
import type { ResearchQuery, Source, UsageTotals } from "@/lib/types";

export interface ReportBundle {
  session: SessionRecord;
  events: CouncilEvent[];
  sources: Source[];
  queries: ResearchQuery[];
  tasks: Task[];
  deliverables: Deliverable[];
  usage: UsageTotals;
  agents: AgentRegistry;
  options: Settings["exports"];
}

export async function loadBundle(repo: Repository, session: SessionRecord, options: Settings["exports"]): Promise<ReportBundle> {
  const [events, sources, queries, tasks, deliverables, usage, custom] = await Promise.all([
    repo.events(session.id),
    repo.sources(session.id),
    repo.researchQueries(session.id),
    repo.tasks(session.id),
    repo.deliverables(session.id),
    repo.usage(session.id),
    repo.customAgents(),
  ]);
  return { session, events, sources, queries, tasks, deliverables, usage, agents: new AgentRegistry(custom), options };
}

export function reportFilename(session: SessionRecord, extension: string): string {
  const slug = session.title
    .normalize("NFKD")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 50);
  return `${slug || "council"}-${session.id.slice(-6)}.${extension}`;
}
