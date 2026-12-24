"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { SessionSummary } from "@/database/records";
import { api, describeError } from "@/lib/client";
import { plural, shortDate } from "@/lib/format";
import type { ResearchQuery } from "@/lib/types";
import { SessionRow } from "./session-row";
import { Button, ButtonLink, Notice, Sheet } from "./ui";

interface Page {
  items: SessionSummary[];
  total: number;
}
type Filter = "all" | "active" | "completed" | "starred";
const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "completed", label: "Decided" },
  { id: "active", label: "Open" },
  { id: "starred", label: "Starred" },
];
const PAGE = 20;

export function HistoryScreen({ initial, searches }: { initial: Page; searches: (ResearchQuery & { sessionId: string; title: string })[] }) {
  const [page, setPage] = useState(initial);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [deleting, setDeleting] = useState<SessionSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);
  const first = useRef(true);

  async function load(offset: number, limit = PAGE) {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (search.trim()) params.set("search", search.trim());
    if (filter === "starred") params.set("starred", "true");
    else if (filter !== "all") params.set("status", filter);
    const request = ++latest.current;
    try {
      const next = await api<Page>(`/api/sessions?${params}`);
      // A slow answer to an old search must not replace the newer one.
      if (request !== latest.current) return;
      setPage((p) => (offset ? { items: [...p.items, ...next.items], total: next.total } : next));
      setError(null);
    } catch (e) {
      if (request === latest.current) setError(describeError(e).message);
    }
  }

  const reload = useRef(load);
  useEffect(() => {
    reload.current = load;
  });
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => void reload.current(0), search ? 250 : 0);
    return () => clearTimeout(timer);
  }, [search, filter]);

  async function star(session: SessionSummary) {
    try {
      await api(`/api/sessions/${session.id}`, { method: "PATCH", body: { starred: !session.starred } });
      await load(0, Math.min(100, Math.max(PAGE, page.items.length)));
    } catch (e) {
      setError(describeError(e).message);
    }
  }

  async function remove(session: SessionSummary) {
    setDeleting(null);
    try {
      await api(`/api/sessions/${session.id}`, { method: "DELETE" });
      await load(0, Math.min(100, Math.max(PAGE, page.items.length)));
    } catch (e) {
      setError(describeError(e).message);
    }
  }

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-5 display text-[clamp(2.6rem,11vw,4rem)]">History</h1>
      <input type="search" aria-label="Search meetings" placeholder="Search questions and verdicts" value={search} onChange={(e) => setSearch(e.target.value)} className="field" />
      <div role="group" aria-label="Filter" className="my-4 flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)} className={`min-h-10 rounded-full border px-4 ${filter === f.id ? "border-accent bg-accent/12 font-semibold text-accent" : "border-line-strong text-soft"}`}>
            {f.label}
          </button>
        ))}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <p role="status" className="mb-3 text-sm text-faint">
        {plural(page.total, "meeting")}
      </p>
      {page.items.length === 0 ? (
        <div className="rounded-card border border-dashed border-line-strong p-5">
          <p className="mb-3 text-soft">{search || filter !== "all" ? "Nothing matches. Try other words or another filter." : "You have not held a meeting yet."}</p>
          {!search && filter === "all" && <ButtonLink href="/new">Start a meeting</ButtonLink>}
        </div>
      ) : (
        <ul className="space-y-3">
          {page.items.map((s) => (
            <SessionRow
              key={s.id}
              session={s}
              action={
                <span className="flex flex-col justify-between py-1.5 pr-1.5">
                  <button type="button" onClick={() => star(s)} aria-pressed={s.starred} aria-label={`Star ${s.title}`} className={`grid size-11 place-items-center rounded-lg hover:bg-raised ${s.starred ? "text-accent" : "text-faint"}`}>
                    <svg viewBox="0 0 24 24" className="size-5.5" fill={s.starred ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
                      <path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8-5 2.8 1.1-5.5L4 9.7 9.6 9Z" />
                    </svg>
                  </button>
                  <button type="button" onClick={() => setDeleting(s)} aria-label={`Delete ${s.title}`} className="grid size-11 place-items-center rounded-lg text-faint hover:bg-raised hover:text-reject">
                    <svg viewBox="0 0 24 24" className="size-5.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M5 7h14M10 7V4.5h4V7M7 7l.8 12.5h8.4L17 7M10.2 10.5v5.5M13.8 10.5v5.5" />
                    </svg>
                  </button>
                </span>
              }
            />
          ))}
        </ul>
      )}
      {page.items.length < page.total && (
        <Button className="mt-4 w-full" onClick={() => load(page.items.length)}>
          Show more
        </Button>
      )}

      {searches.length > 0 && (
        <details className="mt-10">
          <summary className="flex min-h-12 list-none items-center text-lg font-semibold">Web searches the council made ({searches.length})</summary>
          <ul className="divide-y divide-line">
            {searches.map((q, i) => (
              <li key={i} className="py-2.5">
                <p>“{q.query}”</p>
                <p className="text-sm text-faint">
                  {q.error ? "Failed" : plural(q.resultCount, "result")} from {q.provider}, {shortDate(q.createdAt)}, for{" "}
                  <Link href={`/session/${q.sessionId}`} className="text-soft underline underline-offset-2">
                    {q.title}
                  </Link>
                </p>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Sheet open={deleting !== null} onClose={() => setDeleting(null)} title="Delete this meeting?">
        <p className="font-semibold">{deleting?.title}</p>
        <p className="mt-1 text-soft">The record, plan and documents are removed. This cannot be undone.</p>
        <div className="mt-5 flex gap-3">
          <Button variant="danger" onClick={() => deleting && remove(deleting)}>
            Delete for good
          </Button>
          <Button onClick={() => setDeleting(null)}>Keep it</Button>
        </div>
      </Sheet>
    </div>
  );
}
