"use client";

import { useState } from "react";
import type { AgentDefinition } from "@/agents/types";
import type { Template } from "@/database/records";
import { api, describeError } from "@/lib/client";
import { DOMAINS, type Domain } from "@/lib/types";
import { Avatar } from "../avatar";
import { Button, Field, Heading, Notice, Sheet, Tag } from "../ui";
import { PROVIDER_NAMES } from "./model";
import { ModelPicker, type RealProvider } from "./model-picker";
import type { SectionProps } from "./screen";

const DOMAIN_LABELS: Record<Domain, string> = {
  strategy: "Strategy",
  finance: "Money",
  technology: "Technology",
  market: "Markets",
  marketing: "Marketing",
  risk: "Risk",
  legal: "Law",
  customer: "Customers",
  execution: "Delivery",
  innovation: "New ideas",
  people: "People",
  critique: "Criticism",
};

export function CouncilSection({ draft, set, initialAgents, initialTemplates }: SectionProps & { initialAgents: AgentDefinition[]; initialTemplates: Template[] }) {
  const [agents, setAgents] = useState(initialAgents);
  const [templates, setTemplates] = useState(initialTemplates);
  const [open, setOpen] = useState<AgentDefinition | null>(null);
  const [form, setForm] = useState<AgentDefinition | "new" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = async () => setAgents((await api<{ agents: AgentDefinition[] }>("/api/agents")).agents);
  const name = (id: string) => agents.find((a) => a.id === id)?.name ?? "a removed expert";

  function setModel(id: string, choice: { provider: RealProvider; model: string } | null) {
    const { [id]: _old, ...rest } = draft.agentModels;
    set({ agentModels: choice ? { ...rest, [id]: choice } : rest });
  }

  return (
    <>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Council size" hint="Automatic uses more experts for harder problems.">
          {({ id, describedBy }) => (
            <select id={id} aria-describedby={describedBy} value={draft.councilSize} onChange={(e) => set({ councilSize: e.target.value === "auto" ? "auto" : Number(e.target.value) })} className="field">
              <option value="auto">Automatic, 3 to 7</option>
              {[3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n} experts
                </option>
              ))}
            </select>
          )}
        </Field>
        <Field label="Most debate rounds" hint="Openings are round 1. More rounds cost more.">
          {({ id, describedBy }) => (
            <select id={id} aria-describedby={describedBy} value={draft.maxDebateRounds} onChange={(e) => set({ maxDebateRounds: Number(e.target.value) })} className="field">
              {[2, 3, 4, 5].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          )}
        </Field>
      </div>

      <section>
        <Heading note="Tap an expert to see how they work or to give them their own model." action={<Button onClick={() => setForm("new")}>Create</Button>}>
          Experts
        </Heading>
        <ul className="divide-y divide-line rounded-card border border-line bg-panel">
          {agents.map((a) => {
            const choice = draft.agentModels[a.id];
            return (
              <li key={a.id}>
                <button type="button" onClick={() => setOpen(a)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-raised">
                  <Avatar agentId={a.id} chair={a.id === "chairman"} className="h-13 w-11 shrink-0 rounded-md bg-navy" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {a.name}, <span className="text-soft">{a.role}</span>
                    </span>
                    <span className="block truncate text-sm text-faint">{choice ? `${PROVIDER_NAMES[choice.provider]}: ${choice.model}` : "Uses the main model"}</span>
                  </span>
                  {a.custom && <Tag tone="gold">Yours</Tag>}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <Heading>Council templates</Heading>
        {templates.length === 0 ? (
          <p className="text-soft">None yet. When you choose a council for a meeting, you can save it as a template.</p>
        ) : (
          <ul className="divide-y divide-line rounded-card border border-line bg-panel">
            {templates.map((t) => (
              <li key={t.id} className="flex items-center gap-3 py-2 pr-2 pl-4">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{t.name}</span>
                  <span className="block text-sm text-faint">
                    {t.agentIds.map(name).join(", ")}. Up to {t.maxDebateRounds} rounds.
                  </span>
                </span>
                <Button
                  variant="quiet"
                  aria-label={`Delete template ${t.name}`}
                  onClick={async () => {
                    setError(null);
                    try {
                      await api(`/api/templates/${t.id}`, { method: "DELETE" });
                      setTemplates(templates.filter((x) => x.id !== t.id));
                    } catch (e) {
                      setError(describeError(e).message);
                    }
                  }}
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
        {error && <Notice tone="error">{error}</Notice>}
      </section>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open ? `${open.name}, ${open.role}` : ""}>
        {open && (
          <div className="space-y-5">
            <p>{open.description}</p>
            <dl className="space-y-3">
              {[
                ["Knows about", open.expertise.join(", ")],
                ["Manner", open.personality],
                ["Instructions", open.instructions],
                ["Must show", open.evidenceRequirements.join(" ")],
                ["Limits", open.limitations.join(" ")],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-sm font-semibold">{label}</dt>
                  <dd className="whitespace-pre-wrap text-soft">{value}</dd>
                </div>
              ))}
            </dl>
            <AgentModel choice={draft.agentModels[open.id] ?? null} fallback={{ provider: draft.provider, model: draft.models[draft.provider] }} onChange={(choice) => setModel(open.id, choice)} />
            {open.custom && (
              <Button
                onClick={() => {
                  setForm(open);
                  setOpen(null);
                }}
              >
                Edit this expert
              </Button>
            )}
          </div>
        )}
      </Sheet>

      <Sheet open={form !== null} onClose={() => setForm(null)} title={form === "new" ? "Create an expert" : "Edit expert"}>
        {form && (
          <AgentForm
            agent={form === "new" ? null : form}
            onDone={async () => {
              await reload();
              setForm(null);
            }}
          />
        )}
      </Sheet>
    </>
  );
}

function AgentModel({ choice, fallback, onChange }: { choice: { provider: RealProvider; model: string } | null; fallback: { provider: RealProvider; model: string }; onChange: (choice: { provider: RealProvider; model: string } | null) => void }) {
  const [provider, setProvider] = useState<RealProvider | "main">(choice?.provider ?? "main");
  return (
    <div className="space-y-4 rounded-card border border-line bg-navy p-4">
      <Field label="Model for this expert" hint="Different models for different experts can bring out real disagreement.">
        {({ id, describedBy }) => (
          <select
            id={id}
            aria-describedby={describedBy}
            value={provider}
            onChange={(e) => {
              const next = e.target.value as RealProvider | "main";
              setProvider(next);
              // The change counts only once a model is chosen, so a half-made choice is never saved.
              onChange(next === choice?.provider ? choice : null);
            }}
            className="field"
          >
            <option value="main">
              Main model{fallback.model ? ` (${fallback.model})` : ""}
            </option>
            {(Object.keys(PROVIDER_NAMES) as RealProvider[]).map((p) => (
              <option key={p} value={p}>
                {PROVIDER_NAMES[p]}
              </option>
            ))}
          </select>
        )}
      </Field>
      {provider !== "main" && (
        <>
          <ModelPicker key={provider} provider={provider} value={choice?.model ?? ""} onChange={(model) => onChange(model.trim() ? { provider, model } : null)} />
          <p className="text-sm text-faint">Add the key for this provider under AI model. Then save your settings.</p>
        </>
      )}
    </div>
  );
}

function AgentForm({ agent, onDone }: { agent: AgentDefinition | null; onDone: () => Promise<void> }) {
  const [form, setForm] = useState({
    name: agent?.name ?? "",
    role: agent?.role ?? "",
    description: agent?.description ?? "",
    expertise: agent?.expertise.join(", ") ?? "",
    personality: agent?.personality ?? "",
    instructions: agent?.instructions ?? "",
  });
  const [domains, setDomains] = useState<Domain[]>(() =>
    Object.entries(agent?.affinity ?? {})
      .sort((a, b) => b[1] - a[1])
      .map(([d]) => d as Domain),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError(null);
    try {
      await action();
      await onDone();
    } catch (e) {
      setError(describeError(e).message);
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const body = { ...form, personality: form.personality.trim() || undefined, expertise: form.expertise.split(",").map((x) => x.trim()).filter(Boolean), domains };
        void run(() => api(agent ? `/api/agents/${agent.id}` : "/api/agents", { method: agent ? "PUT" : "POST", body }));
      }}
    >
      <div className="grid grid-cols-2 gap-4">
        <Field label="Name">{({ id }) => <input id={id} required maxLength={30} placeholder="Verdict" value={form.name} onChange={(e) => set({ name: e.target.value })} className="field" />}</Field>
        <Field label="Role">{({ id }) => <input id={id} required maxLength={50} placeholder="Tax Specialist" value={form.role} onChange={(e) => set({ role: e.target.value })} className="field" />}</Field>
      </div>
      <Field label="What they do">{({ id }) => <input id={id} required maxLength={240} placeholder="Finds tax and compliance costs people forget." value={form.description} onChange={(e) => set({ description: e.target.value })} className="field" />}</Field>
      <Field label="Knows about" hint="Up to six areas, separated by commas.">
        {({ id, describedBy }) => <input id={id} aria-describedby={describedBy} required placeholder="GST, invoicing, small-company tax" value={form.expertise} onChange={(e) => set({ expertise: e.target.value })} className="field" />}
      </Field>
      <Field label="Instructions" hint="How they should think, what they check first and what they push back on.">
        {({ id, describedBy }) => <textarea id={id} aria-describedby={describedBy} required minLength={30} maxLength={4000} rows={5} value={form.instructions} onChange={(e) => set({ instructions: e.target.value })} className="field" />}
      </Field>
      <Field label="Manner (optional)">{({ id }) => <input id={id} maxLength={240} placeholder="Precise and dry." value={form.personality} onChange={(e) => set({ personality: e.target.value })} className="field" />}</Field>
      <fieldset>
        <legend className="font-medium">Topics</legend>
        <p className="mb-2 text-sm text-faint">Choose up to four. The first is their speciality and decides when they are picked.</p>
        <div className="flex flex-wrap gap-2">
          {DOMAINS.map((d) => {
            const at = domains.indexOf(d);
            return (
              <button key={d} type="button" aria-pressed={at >= 0} disabled={at < 0 && domains.length >= 4} onClick={() => setDomains(at >= 0 ? domains.filter((x) => x !== d) : [...domains, d])} className={`min-h-10 rounded-full border px-3.5 text-sm disabled:opacity-40 ${at >= 0 ? "border-gold bg-gold/12 font-semibold text-gold" : "border-line-strong text-soft"}`}>
                {at >= 0 && `${at + 1}. `}
                {DOMAIN_LABELS[d]}
              </button>
            );
          })}
        </div>
      </fieldset>
      {error && <Notice tone="error">{error}</Notice>}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" busy={busy} disabled={domains.length === 0}>
          {agent ? "Save expert" : "Create expert"}
        </Button>
        {agent && (
          <Button variant="danger" busy={busy} onClick={() => run(() => api(`/api/agents/${agent.id}`, { method: "DELETE" }))}>
            Delete expert
          </Button>
        )}
      </div>
    </form>
  );
}
