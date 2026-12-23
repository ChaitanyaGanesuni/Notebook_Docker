"use client";

import { useState } from "react";
import { api, describeError } from "@/lib/client";
import { Button, Notice } from "../ui";

interface Result {
  tone: "info" | "warning" | "error";
  title: string;
  text?: string;
}

/** Makes one small real call to the provider and reports exactly what came back. */
export function TestButton({ target, label, before }: { target: "model" | "research"; label: string; before: () => Promise<boolean> }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function test() {
    setBusy(true);
    setResult(null);
    try {
      if (await before()) {
        const r = await api<{ latencyMs: number; detail: string; structured?: boolean }>("/api/providers/test", { method: "POST", body: { target } });
        setResult({ tone: r.structured === false ? "warning" : "info", title: r.structured === false ? "Connected, with a problem" : "It works", text: `${r.detail} Took ${(r.latencyMs / 1000).toFixed(1)} seconds.` });
      }
    } catch (e) {
      const { message, hint } = describeError(e);
      setResult({ tone: "error", title: message, text: hint });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <Button onClick={test} busy={busy}>
        {busy ? "Waiting for the answer" : label}
      </Button>
      {result && (
        <Notice tone={result.tone} title={result.title}>
          {result.text}
        </Notice>
      )}
    </div>
  );
}
