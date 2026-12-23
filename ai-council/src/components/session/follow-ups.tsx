"use client";

import { useState } from "react";
import { Avatar } from "@/components/avatar";
import { Button, Field, Notice } from "@/components/ui";
import { CHAIRMAN_ID } from "@/agents/types";
import { api, RequestError } from "@/lib/client";
import type { Brief } from "@/orchestration/schemas";

/** The Chairman's essential questions. Each can be skipped. */
export function FollowUps({ sessionId, brief, onStarted }: { sessionId: string; brief: Brief; onStarted: () => void }) {
  const questions = brief.missing_information.filter((m) => m.essential);
  const [answers, setAnswers] = useState<string[]>(() => questions.map(() => ""));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);

  async function send(values: string[], sensitiveConfirmed = false) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/sessions/${sessionId}/brief`, {
        method: "POST",
        body: { answers: questions.map((q, i) => ({ question: q.question, answer: values[i] })), sensitiveConfirmed },
      });
      onStarted();
    } catch (e) {
      setError(e as RequestError);
      setBusy(false);
    }
  }

  return (
    <form
      className="mx-auto max-w-2xl space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        void send(answers);
      }}
    >
      <div className="flex gap-4">
        <Avatar agentId={CHAIRMAN_ID} chair className="h-20 w-18 shrink-0 rounded-lg bg-navy" />
        <div>
          <p className="kicker">
            <span className="text-gold">Meridian</span> needs {questions.length === 1 ? "one thing" : `${questions.length} things`} before choosing the council
          </p>
          <p className="mt-1 font-serif text-xl leading-snug text-pretty">{brief.statement}</p>
        </div>
      </div>
      {questions.map((q, i) => (
        <Field key={q.question} label={q.question} hint={q.item}>
          {({ id, describedBy }) => (
            <textarea id={id} aria-describedby={describedBy} rows={2} maxLength={2000} value={answers[i]} onChange={(e) => setAnswers(answers.map((a, j) => (j === i ? e.target.value : a)))} className="field" />
          )}
        </Field>
      ))}
      {error && (
        <Notice
          tone={error.code === "sensitive_data" ? "warning" : "error"}
          title={error.message}
          action={
            error.code === "sensitive_data" && (
              <Button onClick={() => send(answers, true)} busy={busy}>
                Send it anyway
              </Button>
            )
          }
        >
          {error.hint}
        </Notice>
      )}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" variant="primary" busy={busy} disabled={answers.every((a) => !a.trim())}>
          Send answers
        </Button>
        <Button onClick={() => send(questions.map(() => ""))} busy={busy}>
          Skip and use assumptions
        </Button>
      </div>
    </form>
  );
}
