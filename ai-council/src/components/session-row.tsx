import Link from "next/link";
import type { ReactNode } from "react";
import type { SessionSummary } from "@/database/records";
import { shortDate } from "@/lib/format";
import { CATEGORY_LABELS, type Category } from "@/lib/types";
import { Avatar } from "./avatar";
import { Tag } from "./ui";
import { OutcomeBadge } from "./votes";

const STATUS: Partial<Record<SessionSummary["status"], string>> = {
  draft: "Not started",
  needs_input: "Waiting for your answers",
  council_ready: "Council ready to meet",
  running: "In session",
  interrupted: "Paused",
  failed: "Stopped by a problem",
};

export function SessionRow({ session, action }: { session: SessionSummary; action?: ReactNode }) {
  const { status } = session;
  return (
    <li className="flex items-stretch gap-1 rounded-card border border-line bg-panel transition-colors hover:border-line-strong">
      <Link href={`/session/${session.id}`} className="min-w-0 flex-1 p-4">
        <div className="mb-1.5 flex flex-wrap items-center gap-2">
          {session.outcome ? <OutcomeBadge outcome={session.outcome} /> : <Tag tone={status === "running" ? "cyan" : "gold"}>{STATUS[status] ?? "Finished"}</Tag>}
          {session.isDemo && <Tag tone="cyan">Sample</Tag>}
          <span className="text-sm text-faint">
            {session.category && `${CATEGORY_LABELS[session.category as Category]}, `}
            {shortDate(session.createdAt)}
          </span>
        </div>
        <h3 className="font-serif text-xl leading-snug">{session.title}</h3>
        {session.headline && <p className="mt-1 line-clamp-2 text-soft">{session.headline}</p>}
        {session.members.length > 0 && (
          <div className="mt-2.5 flex items-center gap-3">
            <span className="flex -space-x-2.5" aria-hidden="true">
              {session.members.map((id) => (
                <Avatar key={id} agentId={id} className="h-9 w-8 rounded-md border border-line bg-navy" />
              ))}
            </span>
            {session.taskProgress !== null && (
              <span className="text-sm tabular-nums text-faint">
                Plan {session.taskProgress}% done
              </span>
            )}
          </div>
        )}
      </Link>
      {action}
    </li>
  );
}
