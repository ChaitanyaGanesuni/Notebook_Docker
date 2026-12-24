"use client";

import { useState } from "react";
import { Poster, whoStyle } from "@/components/poster";
import { Button, Field, Notice } from "@/components/ui";
import { api, RequestError } from "@/lib/client";
import type { AgentProfile } from "@/lib/types";
import type { Brief } from "@/orchestration/schemas";

/** The Chairman's essential questions. Each can be skipped. */
export function FollowUps({ sessionId, brief, chairman, onStarted }: { sessionId: string; brief: Brief; chairman: AgentProfile; onStarted: () => void }) {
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
      <div className="room -mx-4 -mt-6 grid grid-cols-[2fr_3fr] sm:mx-0 sm:mt-0 sm:overflow-hidden sm:rounded-card" style={whoStyle(chairman.id)}>
        <Poster agent={chairman} className="min-h-56" />
        <div className="p-4 sm:p-6">
          <h1 className="font-semibold">
            {chairman.name} needs {questions.length === 1 ? "one thing" : `${questions.length} things`} before choosing the council
          </h1>
          <p className="mt-2 font-serif text-lg leading-snug text-pretty sm:text-xl">{brief.statement}</p>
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
