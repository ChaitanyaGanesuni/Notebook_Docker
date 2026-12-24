"use client";

import type { ResearchProviderId } from "@/lib/types";
import { Field, Notice } from "../ui";
import { KeyField } from "./key-field";
import type { SectionProps } from "./screen";
import { TestButton } from "./test-button";

const OPTIONS: { id: ResearchProviderId; label: string }[] = [
  { id: "none", label: "Off: rely on what the models know" },
  { id: "tavily", label: "Tavily: web search made for AI" },
  { id: "brave", label: "Brave Search" },
  { id: "searxng", label: "SearXNG: your own search server" },
  { id: "wikipedia", label: "Wikipedia: background facts, no key" },
];

export function ResearchSection({ view, draft, set, applied, save, dirty }: SectionProps) {
  const { research } = draft;
  const change = (patch: Partial<typeof research>) => set({ research: { ...research, ...patch } });
  return (
    <>
      <Field label="Web research" hint="Search terms are sent to this service. Sources are saved with links and dates.">
        {({ id, describedBy }) => (
          <select id={id} aria-describedby={describedBy} value={research.provider} onChange={(e) => change({ provider: e.target.value as ResearchProviderId })} className="field">
            {OPTIONS.map((o) => (
              <option key={o.id} value={o.id} disabled={o.id === "searxng" && !view.server.searxng}>
                {o.label}
                {o.id === "searxng" && !view.server.searxng ? " (set SEARXNG_URL on the server first)" : ""}
              </option>
            ))}
          </select>
        )}
      </Field>
      {research.provider === "none" && <Notice>Without research, nothing in a meeting can count as a sourced fact. The council labels its claims as estimates or assumptions.</Notice>}
      {research.provider === "wikipedia" && <Notice>Wikipedia is good for background. It rarely has prices, competitors or news.</Notice>}
      {(research.provider === "tavily" || research.provider === "brave") && (
        <KeyField key={research.provider} name={research.provider} label={research.provider === "tavily" ? "Tavily API key" : "Brave Search API key"} view={view} applied={applied} hint={research.provider === "tavily" ? "Create one at tavily.com." : "Create one at brave.com/search/api."} />
      )}
      {research.provider !== "none" && (
        <>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Searches per meeting">
              {({ id }) => (
                <select id={id} value={research.maxQueries} onChange={(e) => change({ maxQueries: Number(e.target.value) })} className="field">
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              )}
            </Field>
            <Field label="Most sources">
              {({ id }) => (
                <select id={id} value={research.maxSources} onChange={(e) => change({ maxSources: Number(e.target.value) })} className="field">
                  {[...new Set([4, 6, 8, 10, 12, 16, 20, research.maxSources])].sort((a, b) => a - b).map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              )}
            </Field>
          </div>
          <label className="flex min-h-11 items-start gap-3">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-accent" checked={research.followUps} onChange={(e) => change({ followUps: e.target.checked })} />
            <span>
              Let experts ask for more searches
              <span className="block text-sm text-faint">One extra round after the openings, to check claims they disagree on.</span>
            </span>
          </label>
          <TestButton target="research" label="Test research" before={async () => !dirty || save()} />
        </>
      )}
    </>
  );
}
