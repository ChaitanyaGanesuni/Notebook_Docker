"use client";

import { useState } from "react";
import type { Criterion } from "@/lib/types";
import { DEFAULT_CRITERIA } from "@/scoring";
import { Button, Card, Field } from "../ui";
import type { SectionProps } from "./screen";

export function ScoringSection({ draft, set }: SectionProps) {
  const { criteria } = draft;
  const [adding, setAdding] = useState(false);
  const total = criteria.reduce((s, c) => s + c.weight, 0);
  const update = (id: string, patch: Partial<Criterion>) => set({ criteria: criteria.map((c) => (c.id === id ? { ...c, ...patch } : c)) });
  return (
    <>
      <p className="prose-line text-soft">Every expert rates every option on these criteria. A higher weight makes a criterion count for more. Zero leaves it out of the total.</p>
      <ul className="space-y-3">
        {criteria.map((c) => (
          <li key={c.id}>
            <Card>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-semibold">{c.label}</h3>
                <span className="text-sm tabular-nums text-soft">{total > 0 ? Math.round((c.weight / total) * 100) : 0}% of the score</span>
              </div>
              <p className="text-sm text-faint">{c.guide}</p>
              <div className="mt-2 flex items-center gap-3">
                <input type="range" min={0} max={5} step={0.5} value={c.weight} aria-label={`Weight of ${c.label}`} onChange={(e) => update(c.id, { weight: Number(e.target.value) })} className="h-11 flex-1 accent-accent" />
                <span className="w-8 text-right font-semibold tabular-nums">{c.weight}</span>
                <Button variant="quiet" className="px-3" disabled={criteria.length <= 2} aria-label={`Remove ${c.label}`} onClick={() => set({ criteria: criteria.filter((x) => x.id !== c.id) })}>
                  Remove
                </Button>
              </div>
            </Card>
          </li>
        ))}
      </ul>
      {adding ? (
        <NewCriterion
          taken={criteria.map((c) => c.id)}
          onAdd={(c) => {
            set({ criteria: [...criteria, c] });
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      ) : (
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setAdding(true)} disabled={criteria.length >= 10}>
            Add a criterion
          </Button>
          <Button variant="quiet" onClick={() => set({ criteria: DEFAULT_CRITERIA })}>
            Use the defaults
          </Button>
        </div>
      )}
    </>
  );
}

function NewCriterion({ taken, onAdd, onCancel }: { taken: string[]; onAdd: (c: Criterion) => void; onCancel: () => void }) {
  const [label, setLabel] = useState("");
  const [high, setHigh] = useState("");
  const [low, setLow] = useState("");
  return (
    <form
      className="space-y-4 rounded-card border border-line bg-panel p-4"
      onSubmit={(e) => {
        e.preventDefault();
        const stem = label.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^[^a-z]+|_+$/g, "").slice(0, 24) || "criterion";
        let id = stem;
        for (let n = 2; taken.includes(id); n++) id = `${stem}_${n}`;
        onAdd({ id, label: label.trim(), guide: `10 = ${high.trim()}, 1 = ${low.trim()}`, weight: 1 });
      }}
    >
      <Field label="Name">{({ id }) => <input id={id} autoFocus required maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Family time" className="field" />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="A 10 means">{({ id }) => <input id={id} required maxLength={90} value={high} onChange={(e) => setHigh(e.target.value)} placeholder="no evenings lost" className="field" />}</Field>
        <Field label="A 1 means">{({ id }) => <input id={id} required maxLength={90} value={low} onChange={(e) => setLow(e.target.value)} placeholder="every evening gone" className="field" />}</Field>
      </div>
      <div className="flex gap-2">
        <Button type="submit">Add</Button>
        <Button variant="quiet" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
