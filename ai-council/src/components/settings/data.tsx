"use client";

import { useRef, useState } from "react";
import { api, describeError, download } from "@/lib/client";
import { plural } from "@/lib/format";
import { Button, Field, Heading, Notice, Sheet } from "../ui";
import type { SectionProps } from "./screen";

export function DataSection({ view, draft, set }: SectionProps) {
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [wiping, setWiping] = useState(false);
  const [typed, setTyped] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const { privacy, exports } = draft;

  async function run(action: () => Promise<string | null>) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await action();
      if (text) setMessage({ tone: "info", text });
    } catch (e) {
      setMessage({ tone: "error", text: describeError(e).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="space-y-5">
        <Heading>Privacy</Heading>
        <Check checked={privacy.warnSensitive} onChange={(warnSensitive) => set({ privacy: { ...privacy, warnSensitive } })} label="Warn me before sending sensitive data" note="Looks for card numbers, ID numbers, passwords and keys in what you type or attach." />
        <Field label="Delete meetings after" hint="Counts from the day of the meeting. Starred meetings are kept.">
          {({ id, describedBy }) => (
            <select id={id} aria-describedby={describedBy} value={privacy.retentionDays} onChange={(e) => set({ privacy: { ...privacy, retentionDays: Number(e.target.value) } })} className="field">
              {[...new Set([0, 7, 30, 90, 180, 365, privacy.retentionDays])]
                .sort((a, b) => a - b)
                .map((d) => (
                  <option key={d} value={d}>
                    {d === 0 ? "Never" : plural(d, "day")}
                  </option>
                ))}
            </select>
          )}
        </Field>
        <p className="prose-line text-sm text-faint">
          Meetings are stored in {view.server.database === "sqlite" ? "a SQLite file on this server" : "this server's PostgreSQL database"}. API keys are encrypted. Your questions leave the server only to reach the AI model and, if it is on, the research service.
        </p>
      </section>

      <section className="space-y-5">
        <Heading>Exports</Heading>
        <Check checked={exports.includeTranscript} onChange={(includeTranscript) => set({ exports: { ...exports, includeTranscript } })} label="Include the full discussion" />
        <Check checked={exports.includeSources} onChange={(includeSources) => set({ exports: { ...exports, includeSources } })} label="Include the source list" />
        <Field label="PDF paper size">
          {({ id }) => (
            <select id={id} value={exports.pageSize} onChange={(e) => set({ exports: { ...exports, pageSize: e.target.value as "A4" | "LETTER" } })} className="field">
              <option value="A4">A4</option>
              <option value="LETTER">US Letter</option>
            </select>
          )}
        </Field>
      </section>

      <section>
        <Heading note="A backup holds meetings, plans, experts, templates and settings. It never holds API keys.">Backup</Heading>
        <div className="flex flex-wrap gap-2">
          <Button busy={busy} onClick={() => run(async () => (await download("/api/backup"), null))}>
            Download a backup
          </Button>
          <Button busy={busy} onClick={() => file.current?.click()}>
            Restore a backup
          </Button>
          <input
            ref={file}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            tabIndex={-1}
            aria-label="Backup file"
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              e.target.value = "";
              if (!chosen) return;
              void run(async () => {
                let body: unknown;
                try {
                  body = JSON.parse(await chosen.text());
                } catch {
                  return "That file is not a backup. Nothing was changed.";
                }
                const { sessions, skipped } = await api<{ sessions: number; skipped: number }>("/api/backup", { method: "POST", body });
                return `Restored ${plural(sessions, "meeting")}.${skipped ? ` ${plural(skipped, "meeting")} already here.` : ""}`;
              });
            }}
          />
        </div>
      </section>

      {view.server.passcode && (
        <section>
          <Heading>Access</Heading>
          <Button
            onClick={() =>
              run(async () => {
                await api("/api/logout", { method: "POST" });
                // A full load, so no private page stays in memory.
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination
                window.location.assign("/login");
                return null;
              })
            }
          >
            Sign out on this device
          </Button>
        </section>
      )}

      <section>
        <Heading note="Removes every meeting, including starred ones. Settings, experts and keys stay.">Delete everything</Heading>
        <Button variant="danger" onClick={() => setWiping(true)}>
          Delete all meetings
        </Button>
      </section>

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      <Sheet open={wiping} onClose={() => setWiping(false)} title="Delete all meetings?">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setWiping(false);
            void run(async () => {
              const { deleted } = await api<{ deleted: number }>("/api/sessions", { method: "DELETE", body: { confirm: typed.trim().toLowerCase() } });
              setTyped("");
              return `Deleted ${plural(deleted, "meeting")}.`;
            });
          }}
        >
          <Field label="Type “delete everything” to confirm" hint="This cannot be undone. Download a backup first if you are not sure.">
            {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} autoCapitalize="none" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} className="field" />}
          </Field>
          <Button type="submit" variant="danger" className="mt-5" disabled={typed.trim().toLowerCase() !== "delete everything"}>
            Delete all meetings
          </Button>
        </form>
      </Sheet>
    </>
  );
}

function Check({ checked, onChange, label, note }: { checked: boolean; onChange: (value: boolean) => void; label: string; note?: string }) {
  return (
    <label className="flex min-h-11 items-start gap-3">
      <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span>
        {label}
        {note && <span className="block text-sm text-faint">{note}</span>}
      </span>
    </label>
  );
}
