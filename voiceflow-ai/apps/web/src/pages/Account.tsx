import { Button, Dialog, Field, Input, Notice, PageHead, ThemePicker, turnTheme, when } from "@voiceflow/ui";
import { useState, type FormEvent, type ReactNode } from "react";
import { LoadError } from "../App";
import { api, type Activity } from "../api";
import { attempt, setTheme, useApp, useLoad } from "../store";

export function Account() {
  const { me, theme } = useApp();
  const activity = useLoad(api.activity, []);
  const signOut = () => attempt(api.signOut).then(() => useApp.setState({ me: null }));
  return (
    <>
      <PageHead
        title="Account"
        action={
          <Button className="min-h-11" onClick={() => void signOut()}>
            Sign out
          </Button>
        }
      >
        {me?.email}
      </PageHead>
      <Group title="Appearance">
        <ThemePicker value={theme} onChange={(t, at) => turnTheme(t, at, () => setTheme(t))} />
      </Group>
      <Group title="Password" hint="Changing it signs out every other device.">
        <Password />
      </Group>
      <Group title="Recent activity" hint="Something you don’t recognise? Change your password.">
        {activity.error && <LoadError error={activity.error} retry={() => void activity.reload()} />}
        <ul className="divide-y divide-rule">
          {activity.data?.map((a, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-x-6 py-2.5">
              <span className="font-semibold">{describe(a)}</span>
              <span className="text-soft">{when(a.created_at)}</span>
            </li>
          ))}
        </ul>
      </Group>
      <Group title="Delete account" hint="Removes your account and everything VoiceFlow Cloud keeps for it. What is on your computers stays there.">
        <Delete />
      </Group>
    </>
  );
}

function Group({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="rise grid gap-x-10 gap-y-4 border-t border-rule py-8 md:grid-cols-[16rem_minmax(0,1fr)]">
      <div>
        <h2 className="text-2xl">{title}</h2>
        {hint && <p className="mt-1.5 text-sm text-soft">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

function describe({ action, detail }: Activity): string {
  const at = detail ? ` from ${detail}` : "";
  const named = detail ? ` “${detail}”` : "";
  switch (action) {
    case "account_created":
      return "Account created";
    case "signed_in":
      return `Signed in${at}`;
    case "sign_in_failed":
      return `Wrong password${at}`;
    case "password_changed":
      return detail ? `Password changed ${detail}` : "Password changed";
    case "account_delete_refused":
      return "Account deletion refused: wrong password";
    case "plan_changed":
      return `Plan changed to ${detail}`;
    case "workspace_created":
      return `Workspace${named} created`;
    case "workspace_deleted":
      return `Workspace${named} deleted`;
    case "member_invited":
      return `Invited ${detail}`;
    default:
      return action.replaceAll("_", " ");
  }
}

function Password() {
  const say = useApp((s) => s.say);
  const [now, setNow] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < 10) return setError("Use at least 10 characters for the new password.");
    setBusy(true);
    setError(null);
    try {
      await api.changePassword(now, next);
      setNow("");
      setNext("");
      say("Password changed");
    } catch (x) {
      setError((x as Error).message);
    }
    setBusy(false);
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="grid max-w-sm gap-4">
      <Field label="Current password">{(p) => <Input {...p} type="password" autoComplete="current-password" value={now} onChange={(e) => setNow(e.target.value)} />}</Field>
      <Field label="New password" hint="At least 10 characters.">
        {(p) => <Input {...p} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}
      </Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" busy={busy} disabled={!now || !next} className="justify-self-start">
        Change password
      </Button>
    </form>
  );
}

function Delete() {
  const say = useApp((s) => s.say);
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const close = () => (setOpen(false), setPassword(""), setError(null));
  const remove = async () => {
    try {
      await api.deleteAccount(password);
      useApp.setState({ me: null });
      say("Your account is deleted");
    } catch (x) {
      setError((x as Error).message);
    }
  };
  return (
    <>
      <Button kind="danger" onClick={() => setOpen(true)}>
        Delete account…
      </Button>
      <Dialog
        open={open}
        title="Delete your account?"
        onClose={close}
        footer={
          <>
            <Button onClick={close}>Keep my account</Button>
            <Button kind="danger" disabled={!password} onClick={() => void remove()}>
              Delete everything
            </Button>
          </>
        }
      >
        <p>Your documents, templates, dictionary, synced transcripts and workspaces are deleted from VoiceFlow Cloud now. You can’t undo this.</p>
        <Field label="Your password" error={error}>
          {(p) => <Input {...p} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
        </Field>
      </Dialog>
    </>
  );
}
