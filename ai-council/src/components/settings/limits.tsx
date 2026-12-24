"use client";

import { useState } from "react";
import type { Settings } from "@/lib/settings";
import { Field } from "../ui";
import type { SectionProps } from "./screen";

type Limits = Settings["limits"];
const FIELDS: { key: Exclude<keyof Limits, "maxCostUsd">; label: string; hint: string; min: number; max: number }[] = [
  { key: "maxTotalTokens", label: "Most tokens per meeting", hint: "Reading and writing together. 20,000 to 5,000,000.", min: 20_000, max: 5_000_000 },
  { key: "maxCalls", label: "Most model calls per meeting", hint: "A typical meeting of five uses about 25. 15 to 200.", min: 15, max: 200 },
  { key: "maxOutputTokensPerCall", label: "Most tokens per answer", hint: "Includes the model's thinking. 1,500 to 64,000.", min: 1500, max: 64_000 },
  { key: "callTimeoutSeconds", label: "Give up on a silent model after (seconds)", hint: "Counts from the last sign of life. 15 to 600.", min: 15, max: 600 },
];

export function LimitsSection({ draft, set }: SectionProps) {
  const { limits } = draft;
  const change = (patch: Partial<Limits>) => set({ limits: { ...limits, ...patch } });
  return (
    <>
      <p className="prose-line text-soft">A meeting stops when it reaches any of these. What was said is saved, and you can raise a limit and resume.</p>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Field label="Most money per meeting (US dollars)" hint="Based on the prices the provider publishes. If a price is unknown, only the token and call limits apply.">
            {({ id, describedBy }) => (
              <div className="flex flex-wrap items-center gap-4">
                <NumberInput id={id} describedBy={describedBy} min={0.01} max={500} step="0.01" disabled={limits.maxCostUsd === null} value={limits.maxCostUsd ?? 5} onChange={(maxCostUsd) => change({ maxCostUsd })} className="field max-w-40" />
                <label className="flex min-h-11 items-center gap-2.5">
                  <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={limits.maxCostUsd === null} onChange={(e) => change({ maxCostUsd: e.target.checked ? null : 5 })} />
                  No money limit
                </label>
              </div>
            )}
          </Field>
        </div>
        {FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint}>
            {({ id, describedBy }) => <NumberInput id={id} describedBy={describedBy} min={f.min} max={f.max} step="1" value={limits[f.key]} onChange={(v) => change({ [f.key]: Math.round(v) })} className="field" />}
          </Field>
        ))}
      </div>
    </>
  );
}

/** Lets a number be typed freely and keeps it within range when the field is left. */
function NumberInput({ id, describedBy, min, max, step, value, onChange, disabled, className }: { id: string; describedBy?: string; min: number; max: number; step: string; value: number; onChange: (value: number) => void; disabled?: boolean; className: string }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input
      id={id}
      type="number"
      inputMode="decimal"
      aria-describedby={describedBy}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      value={text ?? value}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => {
        const n = Number(text);
        if (text) onChange(Math.min(max, Math.max(min, Number.isFinite(n) ? n : value)));
        setText(null);
      }}
      className={className}
    />
  );
}
