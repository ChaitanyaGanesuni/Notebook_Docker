import { Button, Field, Input, Mark, Notice, Scene } from "@voiceflow/ui";
import { motion } from "framer-motion";
import { useState, type FormEvent } from "react";
import { api } from "../api";
import { enter, useLoad } from "../store";

export function SignIn() {
  const [create, setCreate] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = useLoad(api.health, []).data?.registration_open ?? false;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (create && password.length < 10) return setError("Use at least 10 characters for the password.");
    setBusy(true);
    setError(null);
    try {
      await (create ? api.register : api.signIn)(email.trim(), password);
      await enter(api.me);
    } catch (x) {
      setError((x as Error).message);
      setBusy(false);
    }
  };

  return (
    <Scene
      mode="idle"
      horizon={0.66}
      origin={0.8}
      className="h-full"
      middle={<motion.span className="sun !absolute left-[78%] z-[1] size-44 -translate-1/2 max-md:size-28" initial={{ top: "95%" }} animate={{ top: create ? "30%" : "46%" }} transition={{ type: "spring", stiffness: 28, damping: 13 }} aria-hidden="true" />}
    >
      <main className="absolute inset-0 z-[4] overflow-y-auto px-[max(4vw,1.25rem)] py-6">
        <div className="flex items-center gap-2.5">
          <Mark size={32} className="text-accent" />
          <span className="font-serif text-xl font-semibold tracking-[-0.02em]">VoiceFlow</span>
        </div>
        <form onSubmit={(e) => void submit(e)} noValidate className="rise paper mt-[8vh] grid max-w-[27rem] gap-5 rounded-[2rem] px-8 py-8 shadow-lift">
          <div>
            <h1 className="text-[2.6rem] leading-tight tracking-[-0.03em]">{create ? "Create your account" : "Welcome back"}</h1>
            <p className="mt-2 text-soft">{create ? "It keeps your documents, templates and dictionary the same on all your computers." : "Read, search and manage what you wrote with your voice."}</p>
          </div>
          <Field label="Email">{(p) => <Input {...p} type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />}</Field>
          <Field label="Password" hint={create ? "At least 10 characters. A short sentence works well." : undefined}>
            {(p) => <Input {...p} type="password" autoComplete={create ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          {error && <Notice tone="error">{error}</Notice>}
          <Button type="submit" kind="primary" busy={busy} disabled={!email || !password} className="min-h-12 !text-base">
            {create ? "Create account" : "Sign in"}
          </Button>
          {open ? (
            <p className="text-sm text-soft">
              {create ? "Already have an account?" : "New here?"}{" "}
              <button type="button" className="font-semibold text-ink underline underline-offset-4" onClick={() => (setCreate(!create), setError(null))}>
                {create ? "Sign in" : "Create an account"}
              </button>
            </p>
          ) : (
            <p className="text-sm text-soft">New accounts are made by this server’s administrator.</p>
          )}
        </form>
      </main>
    </Scene>
  );
}
