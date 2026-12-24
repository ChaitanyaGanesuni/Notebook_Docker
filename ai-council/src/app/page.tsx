import Link from "next/link";
import { BUILT_IN_AGENTS } from "@/agents/registry";
import { Faces } from "@/components/avatar";
import { Lineup } from "@/components/lineup";
import { QuickStart } from "@/components/quick-start";
import { SampleButton } from "@/components/sample-button";
import { SessionRow } from "@/components/session-row";
import { ButtonLink, Heading, Notice } from "@/components/ui";
import { shortDate } from "@/lib/format";
import { SIMULATION_NOTE } from "@/lib/simulation";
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
  // The ten usual seats. The other experts appear when a council is chosen.
  const lineup = BUILT_IN_AGENTS.filter((a) => a.seat === a.id).slice(0, 10).map(profile);
  const plans = recent.items.filter((s) => s.taskProgress !== null && s.taskProgress < 100);

  return (
    <div className="space-y-12">
      <section className="mx-[calc(50%-50vw)] -mt-6">
        <Lineup agents={lineup} />
        <div className="mx-auto max-w-2xl px-4 pt-8 sm:pt-12">
          <h1 className="display mb-5 text-[clamp(3.1rem,14vw,6rem)] leading-[0.84] sm:-mx-10 sm:text-center">What do you need to decide?</h1>
          <QuickStart />
          <p className="mt-5 text-soft">They study your problem alone, argue it out, vote, and hand you a decision with a plan.</p>
          <p className="mt-2 text-sm text-faint">{SIMULATION_NOTE}</p>
        </div>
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
                    <Faces ids={t.agentIds} className="size-9" />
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
