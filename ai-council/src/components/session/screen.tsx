"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CHAIRMAN_ID } from "@/agents/types";
import type { DeliverableType } from "@/execution/catalog";
import { api, describeError } from "@/lib/client";
import type { AgentProfile } from "@/lib/types";
import type { SessionView } from "@/server/sessions";
import { Button, ButtonLink, Notice, Sheet, Tag } from "../ui";
import { CouncilPicker } from "./council-picker";
import { FollowUps } from "./follow-ups";
import { LiveRoom } from "./live-room";
import { Presenter } from "./presenter";
import { Transcript } from "./transcript";
import { useLive } from "./use-live";
import { Verdict } from "./verdict";
import { Work, type WorkData } from "./work";

const TABS = [
  { id: "verdict", label: "Verdict" },
  { id: "work", label: "Plan and documents" },
  { id: "record", label: "Full record" },
] as const;
type Tab = (typeof TABS)[number]["id"];

interface Props {
  initial: SessionView;
  work: WorkData;
  /** Documents the sample meeting can produce. Null for a real meeting, which can produce all of them. */
  sampleDocuments: DeliverableType[] | null;
  tab: Tab;
}

export function SessionScreen({ initial, work: firstWork, sampleDocuments, tab: firstTab }: Props) {
  const live = useLive(initial);
  const { view, state } = live;
  const { session, events } = view;
  const agents = useMemo(() => new Map(view.agents.map((a) => [a.id, a])), [view.agents]);
  const [tab, setTab] = useState<Tab>(firstTab);
  const [work, setWork] = useState(firstWork);
  const [presenting, setPresenting] = useState(false);
  const closePresenter = useCallback(() => setPresenting(false), []);
  const { status } = state;

  // A new step starts at the top of the page, wherever the last button was.
  const seen = useRef(status);
  useEffect(() => {
    if (seen.current !== status) window.scrollTo({ top: 0 });
    seen.current = status;
  }, [status]);

  function openTab(next: Tab) {
    setTab(next);
    window.history.replaceState(null, "", `?tab=${next}`);
  }

  return (
    <div>
      {session.isDemo && status !== "running" && (
        <p className="mb-6 text-sm text-soft">
          <span className="font-semibold text-ink">Sample meeting.</span> The script was written in advance to show how the app works. No AI model is being called.
        </p>
      )}

      {status === "running" && <LiveRoom live={live} agents={agents} />}

      {status === "needs_input" && session.brief && <FollowUps sessionId={session.id} brief={session.brief} chairman={agents.get(CHAIRMAN_ID)!} onStarted={live.follow} />}

      {status === "council_ready" && session.brief && <CouncilPicker view={view} agents={agents} onStarted={live.follow} />}

      {(status === "interrupted" || status === "failed" || status === "draft") && <Paused view={view} agents={agents} onStarted={live.follow} />}

      {status === "completed" && (
        <>
          <div className="mb-6 flex flex-col-reverse gap-x-4 border-b border-line sm:flex-row sm:items-center">
            <div role="tablist" aria-label="Meeting" className="flex min-w-0 flex-1 overflow-x-auto sm:gap-1">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls="tab-panel"
                  onClick={() => openTab(t.id)}
                  className={`-mb-px min-h-12 border-b-2 px-3 whitespace-nowrap ${tab === t.id ? "border-accent font-semibold text-ink" : "border-transparent text-soft hover:text-ink"}`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <Actions view={view} onPresent={() => setPresenting(true)} />
          </div>
          <div role="tabpanel" id="tab-panel" aria-labelledby={`tab-${tab}`}>
            {tab === "verdict" && <Verdict view={view} agents={agents} />}
            {tab === "work" && <Work view={view} agents={agents} data={work} setData={setWork} sampleDocuments={sampleDocuments} />}
            {tab === "record" && <Record view={view} agents={agents} />}
          </div>
        </>
      )}
      {presenting && <Presenter events={events} agents={agents} council={session.council} onClose={closePresenter} />}
    </div>
  );
}

function Actions({ view, onPresent }: { view: SessionView; onPresent: () => void }) {
  const { session } = view;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(session.title);
  const [starred, setStarred] = useState(session.starred);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function change(run: () => Promise<unknown>) {
    setError(null);
    try {
      await run();
      router.refresh();
      return true;
    } catch (e) {
      setError(describeError(e).message);
      return false;
    }
  }

  return (
    <div className="flex gap-2 pb-2 max-sm:[&>button]:flex-1">
      <Button onClick={onPresent}>Play the meeting</Button>
      <Button variant="quiet" onClick={() => setOpen(true)}>
        Manage
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Manage this meeting">
        <div className="space-y-5">
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await change(() => api(`/api/sessions/${session.id}`, { method: "PATCH", body: { title } }))) setOpen(false);
            }}
          >
            <input aria-label="Name" value={title} maxLength={120} required onChange={(e) => setTitle(e.target.value)} className="field" />
            <Button type="submit">Rename</Button>
          </form>
          <div className="flex flex-wrap gap-2">
            <Button
              aria-pressed={starred}
              onClick={async () => {
                if (await change(() => api(`/api/sessions/${session.id}`, { method: "PATCH", body: { starred: !starred } }))) setStarred(!starred);
              }}
            >
              {starred ? "Remove star" : "Star"}
            </Button>
            <ButtonLink href={`/new?from=${session.id}`}>Ask again with changes</ButtonLink>
            <Button variant="danger" onClick={() => setDeleting(true)}>
              Delete
            </Button>
          </div>
          {deleting && (
            <Notice
              tone="error"
              title="Delete this meeting?"
              action={
                <>
                  <Button
                    variant="danger"
                    onClick={async () => {
                      if (await change(() => api(`/api/sessions/${session.id}`, { method: "DELETE" }))) router.push("/history");
                    }}
                  >
                    Delete for good
                  </Button>
                  <Button onClick={() => setDeleting(false)}>Keep it</Button>
                </>
              }
            >
              The record, plan and documents are removed. This cannot be undone.
            </Notice>
          )}
          {error && <Notice tone="error">{error}</Notice>}
        </div>
      </Sheet>
    </div>
  );
}

function Record({ view, agents }: { view: SessionView; agents: Map<string, AgentProfile> }) {
  const { intake } = view.session;
  const facts = [
    ["Goal", intake.objective],
    ["Budget", intake.budget],
    ["Timeline", intake.timeline],
    ["Location", intake.location],
    ["Resources", intake.resources],
    ["Constraints", intake.constraints],
    ["Desired outcome", intake.desiredOutcome],
    ...(intake.answers ?? []).filter((a) => a.answer).map((a) => [a.question, a.answer]),
    ...(intake.attachments ?? []).map((a) => ["Attached", a.name]),
  ].filter((f): f is [string, string] => Boolean(f[1]));
  return (
    <div className="space-y-8">
      <section className="rounded-card border border-line bg-panel p-4 sm:p-5">
        <h2 className="mb-2 font-semibold">The question</h2>
        <p className="prose-line whitespace-pre-wrap text-soft">{intake.problem}</p>
        {facts.length > 0 && (
          <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {facts.map(([label, value]) => (
              <div key={label + value}>
                <dt className="text-sm text-faint">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <Transcript events={view.events} agents={agents} sources={view.sources} />
    </div>
  );
}

function Paused({ view, agents, onStarted }: { view: SessionView; agents: Map<string, AgentProfile>; onStarted: () => void }) {
  const { session, events, sources } = view;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const failed = session.status === "failed";

  async function resume(useCurrentSettings: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/sessions/${session.id}/run`, { method: "POST", body: { useCurrentSettings } });
      onStarted();
    } catch (e) {
      setError(describeError(e));
      setBusy(false);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="mb-3 max-w-3xl font-serif text-3xl leading-tight text-balance">{session.title}</h1>
        <Tag tone={failed ? "plain" : "accent"}>{failed ? "Stopped by a problem" : "Paused"}</Tag>
      </div>
      <Notice
        tone={failed ? "error" : "warning"}
        title={session.error?.message ?? "This meeting was paused before it finished."}
        action={
          <>
            <Button variant="primary" busy={busy} onClick={() => resume(false)}>
              {events.length ? "Resume the meeting" : "Try again"}
            </Button>
            {!session.isDemo && (
              <Button busy={busy} onClick={() => resume(true)}>
                Resume with my current settings
              </Button>
            )}
            {!session.isDemo && (
              <ButtonLink variant="quiet" href="/settings">
                Open settings
              </ButtonLink>
            )}
          </>
        }
      >
        <p>{session.error?.hint}</p>
        <p>{events.length > 0 && "Everything said so far is saved. Only the missing steps will run."}</p>
      </Notice>
      {error && (
        <Notice tone="error" title={error.message}>
          {error.hint}
        </Notice>
      )}
      {events.length > 0 && <Transcript events={events} agents={agents} sources={sources} />}
    </div>
  );
}
