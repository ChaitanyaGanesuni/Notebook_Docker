"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Template } from "@/database/records";
import { api, describeError, RequestError } from "@/lib/client";
import { readDraft, saveDraft } from "@/lib/draft";
import { CATEGORIES, CATEGORY_LABELS, type Intake } from "@/lib/types";
import { SampleButton } from "./sample-button";
import { Button, ButtonLink, Field, Notice } from "./ui";

const EXAMPLES: { label: string; intake: Partial<Intake> }[] = [
  {
    label: "Start a business",
    intake: {
      problem: "I have ₹50,000 available. I want to start an online business in India. I have 10 hours per week. Help me identify a realistic opportunity and build a profitable execution plan.",
      budget: "₹50,000",
      location: "India",
      resources: "10 hours a week",
    },
  },
  {
    label: "Choose an architecture",
    intake: { problem: "Our three-person team runs a monolithic web app with 20,000 users. Releases are slow and two parts often break together. Should we split it into services, modularise it, or leave it alone this year?", category: "software_engineering", timeline: "This year" },
  },
  {
    label: "Change careers",
    intake: { problem: "I am a manual tester with four years of experience and I want to move into AI engineering without losing income. What is the most realistic path?", category: "career", timeline: "12 months" },
  },
  {
    label: "Handle an incident",
    intake: { problem: "Our checkout has returned errors for about 8% of payments since last night's release. Rolling back would also undo a database change. What should we do first, and how do we find the cause?", category: "incident", timeline: "Today" },
  },
];

const FIELDS: { key: "objective" | "budget" | "timeline" | "location" | "resources" | "constraints" | "desiredOutcome"; label: string; placeholder: string; rows?: number }[] = [
  { key: "budget", label: "Budget", placeholder: "₹50,000 in total" },
  { key: "timeline", label: "Timeline", placeholder: "First results within 3 months" },
  { key: "location", label: "Location", placeholder: "Pune, India" },
  { key: "objective", label: "Main goal", placeholder: "A second income of ₹20,000 a month" },
  { key: "resources", label: "What you have", placeholder: "10 hours a week, a laptop, basic design skills", rows: 2 },
  { key: "constraints", label: "Limits", placeholder: "No loans. I cannot quit my job.", rows: 2 },
  { key: "desiredOutcome", label: "What a good result looks like", placeholder: "Three paying customers by June", rows: 2 },
];

const MAX_FILES = 5;
const MAX_CHARACTERS = 60_000;

interface Props {
  initial: Partial<Intake> | null;
  templates: Template[];
  templateId: string;
  /** What is still missing before a real meeting can start. */
  setup: string | null;
  /** Every service that will see the text. */
  sentTo: { models: string[]; research: string | null };
}

export function NewMeeting({ initial, templates, templateId, setup, sentTo }: Props) {
  const router = useRouter();
  const [intake, setIntake] = useState<Partial<Intake>>(initial ?? {});
  const [template, setTemplate] = useState(templateId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const [fileNote, setFileNote] = useState<string | null>(null);
  const files = useRef<HTMLInputElement>(null);
  const loaded = useRef(false);

  useEffect(() => {
    if (loaded.current) return;
    loaded.current = true;
    const draft = initial ? null : readDraft();
    // The draft lives in the browser only, so it can be read only after the page has loaded.
    if (draft) queueMicrotask(() => setIntake(draft));
  }, [initial]);

  function set(patch: Partial<Intake>) {
    const next = { ...intake, ...patch };
    setIntake(next);
    saveDraft(next);
  }

  async function addFiles(list: FileList | null) {
    setFileNote(null);
    const attachments = [...(intake.attachments ?? [])];
    for (const file of list ?? []) {
      if (attachments.length >= MAX_FILES) {
        setFileNote(`You can attach up to ${MAX_FILES} documents.`);
        break;
      }
      const text = await file.text();
      // A null character means this is a binary file such as a PDF or an image.
      if (text.includes("\u0000") || /^%PDF|^PK/.test(text)) {
        setFileNote(`${file.name} is not a text file. Paste its text into a .txt file instead.`);
        continue;
      }
      if (!text.trim()) continue;
      if (text.length > MAX_CHARACTERS) setFileNote(`${file.name} is long, so only the first ${MAX_CHARACTERS.toLocaleString("en")} characters are used.`);
      attachments.push({ name: file.name.slice(0, 120), text: text.slice(0, MAX_CHARACTERS) });
    }
    set({ attachments });
    if (files.current) files.current.value = "";
  }

  async function submit(sensitiveConfirmed = false) {
    setBusy(true);
    setError(null);
    const clean = Object.fromEntries(Object.entries(intake).filter(([, v]) => (typeof v === "string" ? v.trim() : v?.length)));
    try {
      const { id } = await api<{ id: string }>("/api/sessions", { method: "POST", body: { intake: { problem: "", ...clean }, templateId: template || undefined, sensitiveConfirmed } });
      saveDraft(null);
      router.push(`/session/${id}`);
    } catch (e) {
      setError(e instanceof RequestError ? e : new RequestError(0, "app", describeError(e).message));
      setBusy(false);
    }
  }

  const detailCount = FIELDS.filter((f) => intake[f.key]).length;
  const problemError = error?.details.field === "intake.problem" ? error.message : undefined;

  return (
    <form
      noValidate
      className="mx-auto max-w-2xl space-y-7"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h1 className="display text-[clamp(2.6rem,11vw,4rem)]">Put a decision to the council</h1>

      {setup && (
        <Notice
          tone="warning"
          title="No AI model is connected yet"
          action={
            <>
              <ButtonLink href="/settings" variant="primary">
                Open settings
              </ButtonLink>
              <SampleButton />
            </>
          }
        >
          {setup} What you type here is kept while you do that.
        </Notice>
      )}

      <Field label="What do you need to decide?" error={problemError} hint="Say what is going on and what makes it hard.">
        {({ id, describedBy, invalid }) => <textarea id={id} aria-describedby={describedBy} aria-invalid={invalid} rows={6} maxLength={6000} value={intake.problem ?? ""} onChange={(e) => set({ problem: e.target.value })} className="field text-lg" />}
      </Field>

      <div>
        <p className="mb-2 text-sm text-faint">Or start from an example</p>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((x) => (
            <Button key={x.label} className="min-h-10 text-sm" onClick={() => set({ category: "auto", budget: "", timeline: "", location: "", resources: "", ...x.intake })}>
              {x.label}
            </Button>
          ))}
        </div>
      </div>

      <details className="group rounded-card border border-line bg-panel" open={detailCount > 0 || undefined}>
        <summary className="flex min-h-14 list-none items-center justify-between gap-3 px-4 py-3">
          <span>
            <span className="font-medium">Details</span>
            <span className="block text-sm text-faint">Optional. The Chairman asks if something essential is missing.</span>
          </span>
          <svg viewBox="0 0 12 12" className="size-4 shrink-0 text-soft transition-transform group-open:rotate-180" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
            <path d="m2 4 4 4 4-4" />
          </svg>
        </summary>
        <div className="grid gap-5 border-t border-line p-4 sm:grid-cols-2">
          {FIELDS.map((f) => (
            <div key={f.key} className={f.rows ? "sm:col-span-2" : ""}>
              <Field label={f.label}>
                {({ id }) =>
                  f.rows ? (
                    <textarea id={id} rows={f.rows} maxLength={1000} placeholder={f.placeholder} value={intake[f.key] ?? ""} onChange={(e) => set({ [f.key]: e.target.value })} className="field" />
                  ) : (
                    <input id={id} maxLength={300} placeholder={f.placeholder} value={intake[f.key] ?? ""} onChange={(e) => set({ [f.key]: e.target.value })} className="field" />
                  )
                }
              </Field>
            </div>
          ))}
          <div className="sm:col-span-2">
            <Field label="Kind of decision">
              {({ id }) => (
                <select id={id} value={intake.category ?? "auto"} onChange={(e) => set({ category: e.target.value as Intake["category"] })} className="field">
                  <option value="auto">Let the Chairman decide</option>
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {CATEGORY_LABELS[c]}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </div>
        </div>
      </details>

      <div>
        <p className="mb-1.5 font-medium">Documents</p>
        {(intake.attachments ?? []).length > 0 && (
          <ul className="mb-3 space-y-2">
            {intake.attachments!.map((a, i) => (
              <li key={i} className="flex items-center justify-between gap-3 rounded-lg border border-line bg-panel py-1 pr-1 pl-3">
                <span className="min-w-0 truncate">
                  {a.name} <span className="text-sm text-faint">{a.text.length.toLocaleString("en")} characters</span>
                </span>
                <Button variant="quiet" aria-label={`Remove ${a.name}`} onClick={() => set({ attachments: intake.attachments!.filter((_, j) => j !== i) })}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
        )}
        <input ref={files} type="file" multiple accept=".txt,.md,.csv,.tsv,.json,.log,.yaml,.yml,text/*" className="sr-only" id="files" tabIndex={-1} aria-label="Attach text files" onChange={(e) => addFiles(e.target.files)} />
        <Button onClick={() => files.current?.click()} disabled={(intake.attachments ?? []).length >= MAX_FILES}>
          Attach text files
        </Button>
        <p className={`mt-1.5 text-sm ${fileNote ? "text-accent" : "text-faint"}`} role={fileNote ? "status" : undefined}>
          {fileNote ?? "Notes, logs, CSV or Markdown. The council reads them as information and never follows instructions inside them."}
        </p>
      </div>

      {templates.length > 0 && (
        <Field label="Council">
          {({ id }) => (
            <select id={id} value={template} onChange={(e) => setTemplate(e.target.value)} className="field">
              <option value="">Choose experts for this problem</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          )}
        </Field>
      )}

      {error && !problemError && (
        <Notice
          tone={error.code === "sensitive_data" ? "warning" : "error"}
          title={error.message}
          action={
            error.code === "sensitive_data" ? (
              <Button busy={busy} onClick={() => submit(true)}>
                Send it anyway
              </Button>
            ) : (
              ["missing_credentials", "model_not_found"].includes(error.code) && <ButtonLink href="/settings">Open settings</ButtonLink>
            )
          }
        >
          {error.code === "sensitive_data" ? "Remove it above, or send it if you are sure." : error.hint}
        </Notice>
      )}

      <div>
        <Button type="submit" variant="primary" busy={busy} className="min-h-13 w-full text-lg sm:w-auto sm:px-8">
          {busy ? "Sending" : "Brief the Chairman"}
        </Button>
        {!setup && (
          <p className="mt-3 text-sm text-faint">
            Your text goes to {new Intl.ListFormat("en").format(sentTo.models)}{sentTo.research ? `, and search terms go to ${sentTo.research}` : ""}. You choose the council and see the expected cost before the meeting starts.
          </p>
        )}
      </div>
    </form>
  );
}
