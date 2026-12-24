"use client";

import { useEffect, useMemo, useState } from "react";
import { api, describeError } from "@/lib/client";
import { compact, shortDate } from "@/lib/format";
import type { ModelCatalog, ModelInfo } from "@/providers/types";
import { Button, Notice } from "../ui";

export type RealProvider = "anthropic" | "openrouter" | "compatible";

export function priceLabel(model: ModelInfo): string {
  const { inputPerMillion: i, outputPerMillion: o } = model;
  if (i === null || o === null) return "Price not published";
  if (i === 0 && o === 0) return "Listed at $0";
  const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(Math.max(2, 1 - Math.floor(Math.log10(n))))}`;
  return `${money(i)} in, ${money(o)} out per million tokens`;
}

interface Loaded {
  provider: RealProvider;
  catalog?: ModelCatalog;
  error?: { message: string; hint?: string };
}

/** Lists what the provider offers right now, with the prices it publishes. */
export function ModelPicker({ provider, value, onChange, refreshKey = "" }: { provider: RealProvider; value: string; onChange: (model: string) => void; refreshKey?: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [search, setSearch] = useState("");
  const [onlyZero, setOnlyZero] = useState(false);
  const [limit, setLimit] = useState(12);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    api<ModelCatalog>(`/api/models?provider=${provider}`).then(
      (catalog) => current && setLoaded({ provider, catalog }),
      (e) => current && setLoaded({ provider, error: describeError(e) }),
    );
    return () => {
      current = false;
    };
  }, [provider, refreshKey, attempt]);

  const catalog = loaded?.provider === provider ? loaded.catalog : undefined;
  const error = loaded?.provider === provider ? loaded.error : undefined;
  const hasZero = catalog?.models.some((m) => m.inputPerMillion === 0 && m.outputPerMillion === 0);
  const matches = useMemo(() => {
    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
    return (catalog?.models ?? []).filter((m) => words.every((w) => `${m.id} ${m.label}`.toLowerCase().includes(w)) && (!onlyZero || (m.inputPerMillion === 0 && m.outputPerMillion === 0)));
  }, [catalog, search, onlyZero]);

  return (
    <div>
      <label className="block font-medium" htmlFor={`model-${provider}`}>
        Model
      </label>
      <input id={`model-${provider}`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="Choose below or type a model id" autoCapitalize="none" spellCheck={false} className="field mt-1.5" />
      {error && (
        <div className="mt-3">
          <Notice tone="error" title="The model list could not be loaded" action={<Button onClick={() => setAttempt(attempt + 1)}>Try again</Button>}>
            {error.message} {error.hint} You can still type a model id.
          </Notice>
        </div>
      )}
      {!catalog && !error && <p className="mt-3 text-sm text-faint">Loading the model list.</p>}
      {catalog && (
        <div className="mt-3">
          {catalog.models.length > 8 && (
            <div className="mb-2 flex gap-2">
              <input type="search" aria-label="Search models" placeholder="Search models" value={search} onChange={(e) => setSearch(e.target.value)} className="field" />
              {hasZero && (
                <Button aria-pressed={onlyZero} className={onlyZero ? "border-accent! text-accent" : ""} onClick={() => setOnlyZero(!onlyZero)}>
                  $0 only
                </Button>
              )}
            </div>
          )}
          <ul className="overflow-hidden rounded-card border border-line">
            {matches.slice(0, limit).map((m) => (
              <li key={m.id} className="border-b border-line last:border-b-0">
                <button type="button" onClick={() => onChange(m.id)} aria-pressed={m.id === value} className={`flex min-h-14 w-full items-center gap-3 px-4 py-2 text-left ${m.id === value ? "bg-accent/12" : "bg-panel hover:bg-raised"}`}>
                  <span className={`size-4 shrink-0 rounded-full border-2 ${m.id === value ? "border-accent bg-accent" : "border-line-strong"}`} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{m.label}</span>
                    <span className="block text-sm text-faint">
                      {priceLabel(m)}
                      {m.contextWindow ? `, ${compact(m.contextWindow)} context` : ""}
                      {m.structuredOutput === false ? ", no guaranteed JSON" : ""}
                    </span>
                  </span>
                </button>
              </li>
            ))}
            {matches.length === 0 && <li className="bg-panel px-4 py-3 text-soft">No model matches.</li>}
          </ul>
          {matches.length > limit && (
            <Button variant="quiet" className="mt-1" onClick={() => setLimit(limit + 30)}>
              Show more of {matches.length}
            </Button>
          )}
          <p className="mt-2 text-sm text-faint">
            {catalog.priceSource}, as of {shortDate(catalog.pricesAsOf)}. Prices and limits change, so check them with the provider.
          </p>
        </div>
      )}
    </div>
  );
}
