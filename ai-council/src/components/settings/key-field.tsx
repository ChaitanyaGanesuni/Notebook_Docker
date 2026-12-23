"use client";

import { useState } from "react";
import { api, describeError } from "@/lib/client";
import type { KeyName } from "@/providers/registry";
import type { SettingsView } from "@/server/settings";
import { Button, Field } from "../ui";

/** Sends a key to the server once. It is stored encrypted there and can never be read back here. */
export function KeyField({ name, label, view, applied, hint }: { name: KeyName; label: string; view: SettingsView; applied: (view: SettingsView) => void; hint?: string }) {
  const status = view.keys[name];
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function run(action: () => Promise<SettingsView>) {
    setBusy(true);
    setError(undefined);
    try {
      applied(await action());
      setValue("");
    } catch (e) {
      setError(describeError(e).message);
    } finally {
      setBusy(false);
    }
  }

  const state = status.unreadable
    ? "The saved key can no longer be read, because the server's secret changed. Enter it again."
    : status.origin === "settings"
      ? `Saved, ends in ${status.hint?.replace("…", "")}. Enter a new one to replace it.`
      : status.origin === "environment"
        ? `Using the key set on the server, ends in ${status.hint?.replace("…", "")}. A key saved here takes its place.`
        : (hint ?? "Not set yet.");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => api(`/api/settings/keys/${name}`, { method: "PUT", body: { value } }));
      }}
    >
      <Field label={label} hint={state} error={error}>
        {({ id, describedBy, invalid }) => (
          <div className="flex gap-2">
            <input id={id} type="password" autoComplete="off" spellCheck={false} aria-describedby={describedBy} aria-invalid={invalid} value={value} onChange={(e) => setValue(e.target.value)} className="field" />
            <Button type="submit" className="shrink-0 whitespace-nowrap" busy={busy} disabled={!value.trim()}>
              Save key
            </Button>
          </div>
        )}
      </Field>
      {status.origin === "settings" && (
        <Button variant="quiet" className="-ml-3 min-h-10 px-3 text-sm" busy={busy} onClick={() => run(() => api(`/api/settings/keys/${name}`, { method: "DELETE" }))}>
          Remove saved key
        </Button>
      )}
    </form>
  );
}
