"use client";

import { useEffect, useRef, useState } from "react";
import type { AgentDefinition } from "@/agents/types";
import type { Template } from "@/database/records";
import { api, describeError } from "@/lib/client";
import type { Settings } from "@/lib/settings";
import type { SettingsView } from "@/server/settings";
import { Button, Notice } from "../ui";
import { CouncilSection } from "./council";
import { DataSection } from "./data";
import { LimitsSection } from "./limits";
import { ModelSection } from "./model";
import { ResearchSection } from "./research";
import { ScoringSection } from "./scoring";

const TABS = [
  { id: "model", label: "AI model" },
  { id: "council", label: "Council" },
  { id: "scoring", label: "Scoring" },
  { id: "research", label: "Research" },
  { id: "limits", label: "Limits" },
  { id: "data", label: "Privacy and data" },
] as const;
export type SettingsTab = (typeof TABS)[number]["id"];

export interface SectionProps {
  view: SettingsView;
  draft: Settings;
  set: (patch: Partial<Settings>) => void;
  /** Applies a change made on the server at once, such as a saved key. */
  applied: (view: SettingsView) => void;
  /** Saves pending edits, for tests that should use what is on the screen. */
  save: () => Promise<boolean>;
  dirty: boolean;
}

export function SettingsScreen({ initial, agents, templates, tab: firstTab }: { initial: SettingsView; agents: AgentDefinition[]; templates: Template[]; tab: SettingsTab }) {
  const [view, setView] = useState(initial);
  const [draft, setDraft] = useState(initial.settings);
  const [tab, setTab] = useState<SettingsTab>(firstTab);
  const tabs = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(view.settings);

  // On a phone the later tabs start off screen.
  useEffect(() => {
    tabs.current?.querySelector("[aria-selected=true]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab]);

  async function save(): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      const next = await api<SettingsView>("/api/settings", { method: "PUT", body: draft });
      setView(next);
      setDraft(next.settings);
      setSaved(true);
      return true;
    } catch (e) {
      setError(describeError(e));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const section: SectionProps = {
    view,
    draft,
    set: (patch) => {
      setSaved(false);
      setDraft((d) => ({ ...d, ...patch }));
    },
    applied: setView,
    save,
    dirty,
  };

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-4 display text-[clamp(2.6rem,11vw,4rem)]">Settings</h1>
      <div ref={tabs} role="tablist" aria-label="Settings" className="-mx-4 mb-6 flex gap-1 overflow-x-auto border-b border-line px-4">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            aria-controls="settings-panel"
            onClick={() => {
              setTab(t.id);
              window.history.replaceState(null, "", `?tab=${t.id}`);
            }}
            className={`-mb-px min-h-12 border-b-2 px-3 whitespace-nowrap ${tab === t.id ? "border-accent font-semibold" : "border-transparent text-soft hover:text-ink"}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="settings-panel" className="space-y-8">
        {tab === "model" && <ModelSection {...section} />}
        {tab === "council" && <CouncilSection {...section} initialAgents={agents} initialTemplates={templates} />}
        {tab === "scoring" && <ScoringSection {...section} />}
        {tab === "research" && <ResearchSection {...section} />}
        {tab === "limits" && <LimitsSection {...section} />}
        {tab === "data" && <DataSection {...section} />}
      </div>

      {error && (
        <div className="mt-6">
          <Notice tone="error" title={error.message}>
            {error.hint}
          </Notice>
        </div>
      )}
      {(dirty || saved) && (
        <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 mt-8 flex items-center justify-between gap-3 rounded-card border border-line-strong bg-raised p-3 pl-4 sm:bottom-4">
          <span role="status" className={dirty ? "text-soft" : "text-approve"}>
            {dirty ? "You have unsaved changes." : "Saved. New meetings use these settings."}
          </span>
          {dirty && (
            <span className="flex gap-2">
              <Button variant="quiet" onClick={() => setDraft(view.settings)}>
                Undo
              </Button>
              <Button variant="primary" busy={busy} onClick={save}>
                Save
              </Button>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
