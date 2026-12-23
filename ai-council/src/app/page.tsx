import Link from "next/link";
import { AgentRegistry } from "@/agents/registry";
import { CHAIRMAN_ID } from "@/agents/types";
import { Avatar } from "@/components/avatar";
import { QuickStart } from "@/components/quick-start";
import { SampleButton } from "@/components/sample-button";
import { SessionRow } from "@/components/session-row";
import { Stage } from "@/components/stage";
import { ButtonLink, Heading, Notice } from "@/components/ui";
import { shortDate } from "@/lib/format";
import { pageRepo } from "@/server/page";
import { applyRetention, profile } from "@/server/sessions";
import { setupProblem, settingsView } from "@/server/settings";

const FORMAT_NAMES = { pdf: "PDF", md: "Markdown", json: "JSON", xlsx: "Spreadsheet" } as const;

export default async function Home() {
  const repo = await pageRepo();
  await applyRetention(repo);
  const [view, active, recent, reports, templates] = await Promise.all([
    settingsView(repo),
    repo.listSessions({ status: "active", limit: 4 }),
    repo.listSessions({ status: "completed", limit: 6 }),
    repo.reports(5),
    repo.templates(),
  ]);
  const problem = setupProblem(view);
  const registry = new AgentRegistry([]);
  const seats = [CHAIRMAN_ID, "strategist", "financial_analyst", "market_researcher", "risk_analyst", "customer_advocate", "devils_advocate"].map((id) => ({ agent: profile(registry.require(id)) }));
  const plans = recent.items.filter((s) => s.taskProgress !== null && s.taskProgress < 100);

  return (
    <div className="space-y-12">
      <section className="mx-[calc(50%-50vw)] -mt-6 border-b border-line bg-navy px-4 pt-6 pb-8">
        <Stage seats={seats} speaking={[]} />
        <h1 className="mx-auto mt-10 mb-5 max-w-2xl text-center font-serif text-[2.1rem] leading-[1.15] text-balance sm:text-5xl">What do you need to decide?</h1>
        <QuickStart />
        <p className="mx-auto mt-4 max-w-2xl text-sm text-faint">Three to seven AI experts study your problem alone, argue it out, vote, and leave you with a decision and a plan.</p>
      </section>

      {problem && (
        <Notice
          tone="warning"
          title="Connect an AI model to hold your own meetings"
          action={
            <>
              <ButtonLink href="/settings" variant="primary">
                Open settings
              </ButtonLink>
              <SampleButton />
            </>
          }
        >
          {problem} Until then you can watch the sample, which is a written script and needs no key.
        </Notice>
      )}

      {active.items.length > 0 && (
        <section>
          <Heading>Open meetings</Heading>
          <ul className="grid gap-3 md:grid-cols-2">
            {active.items.map((s) => (
              <SessionRow key={s.id} session={s} />
            ))}
          </ul>
        </section>
      )}

      <section>
        <Heading action={recent.total > recent.items.length && <ButtonLink href="/history">All {recent.total}</ButtonLink>}>Recent decisions</Heading>
        {recent.items.length > 0 ? (
          <ul className="grid gap-3 md:grid-cols-2">
            {recent.items.map((s) => (
              <SessionRow key={s.id} session={s} />
            ))}
          </ul>
        ) : (
          <div className="rounded-card border border-dashed border-line-strong p-5 text-soft">
            <p className="mb-3">Finished meetings appear here with their verdicts.</p>
            {!problem && <SampleButton />}
          </div>
        )}
      </section>

      <div className="grid gap-12 md:grid-cols-2">
        {plans.length > 0 && (
          <section>
            <Heading>Plans in progress</Heading>
            <ul className="space-y-4">
              {plans.map((s) => (
                <li key={s.id}>
                  <Link href={`/session/${s.id}?tab=work`} className="block rounded-lg py-1">
                    <span className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate font-medium">{s.title}</span>
                      <span className="text-sm tabular-nums text-faint">{s.taskProgress}%</span>
                    </span>
                    <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-line">
                      <span className="block h-full rounded-full bg-approve" style={{ width: `${s.taskProgress}%` }} />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section>
          <Heading>Council templates</Heading>
          {templates.length > 0 ? (
            <ul className="space-y-2">
              {templates.map((t) => (
                <li key={t.id}>
                  <Link href={`/new?template=${t.id}`} className="flex min-h-14 items-center gap-3 rounded-card border border-line bg-panel px-4 py-2 hover:border-line-strong">
                    <span className="min-w-0 flex-1 truncate font-medium">{t.name}</span>
                    <span className="flex -space-x-2.5" aria-hidden="true">
                      {t.agentIds.map((id) => (
                        <Avatar key={id} agentId={id} className="h-9 w-8 rounded-md border border-line bg-navy" />
                      ))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-soft">Save a council you like and it will be one tap away here. Without a template, the council is chosen for each problem.</p>
          )}
        </section>

        {reports.length > 0 && (
          <section>
            <Heading>Saved reports</Heading>
            <ul className="divide-y divide-line">
              {reports.map((r) => (
                <li key={r.id}>
                  <Link href={`/session/${r.sessionId}?tab=work`} className="flex min-h-12 items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate">{r.sessionTitle}</span>
                    <span className="shrink-0 text-sm text-faint">
                      {FORMAT_NAMES[r.format]}, {shortDate(r.createdAt)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
