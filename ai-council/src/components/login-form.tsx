"use client";

import { useState } from "react";
import { api, describeError } from "@/lib/client";
import { Avatar } from "./avatar";
import { Button, Field, Notice } from "./ui";

export function LoginForm({ next, askName, nameOptional }: { next: string; askName: boolean; nameOptional: boolean }) {
  const [name, setName] = useState("");
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-5 py-10">
      <Avatar agentId="chairman" chair className="mx-auto mb-4 w-28" />
      <h1 className="mb-6 text-center font-serif text-3xl">AI Council</h1>
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await api("/api/login", { method: "POST", body: { name: name || undefined, passcode } });
            window.location.assign(next);
          } catch (e) {
            setError(describeError(e).message);
            setBusy(false);
          }
        }}
      >
        {askName && <Field label={nameOptional ? "Name (leave empty for the owner)" : "Name"}>{({ id }) => <input id={id} autoComplete="username" autoCapitalize="none" required={!nameOptional} value={name} onChange={(e) => setName(e.target.value)} className="field" />}</Field>}
        <Field label="Passcode">{({ id }) => <input id={id} type="password" autoComplete="current-password" required value={passcode} onChange={(e) => setPasscode(e.target.value)} className="field" />}</Field>
        {error && <Notice tone="error">{error}</Notice>}
        <Button type="submit" variant="primary" busy={busy} className="w-full">
          Sign in
        </Button>
      </form>
    </main>
  );
}
