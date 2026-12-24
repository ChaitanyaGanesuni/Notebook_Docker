import { Button, Mark, Notice, cx } from "@voiceflow/ui";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { api } from "../api";
import { SessionError } from "../components/ErrorNotice";
import { MicTest } from "../components/MicTest";
import { ProviderForm } from "../components/ProviderForm";
import { RecorderLine } from "../components/Recorder";
import { ShortcutField } from "../components/ShortcutField";
import { SpeechModels } from "../components/SpeechModels";
import { plainShortcut } from "../format";
import { attempt, useApp, useBoot } from "../store";

const STEPS = ["Welcome", "Microphone", "Transcription", "AI rewriting", "Try it"];

export function Onboarding() {
  const [step, setStep] = useState(0);
  const { settings, models, stt, has_ai } = useBoot();
  const { patch, refresh } = useApp();
  const [heard, setHeard] = useState(false);
  const canTranscribe = settings.stt_source === "local" ? models.some((m) => m.id === settings.local_model && m.installed) : !!stt;
  const next = () => setStep((s) => s + 1);
  const finish = async () => {
    await api.cancel().catch(() => {});
    if (await patch({ onboarded: true })) await refresh();
  };

  return (
    <main className="grid h-full overflow-y-auto p-8">
      <div className="paper m-auto grid w-full max-w-3xl gap-8 rounded-3xl border border-rule p-10 shadow-sheet">
        <div className="flex items-center justify-between gap-6">
          <span className="flex items-center gap-2 font-serif text-lg font-semibold">
            <Mark size={28} className="text-accent" /> VoiceFlow AI
          </span>
          <ol className="flex gap-1.5" aria-label="Setup steps">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? "step" : undefined} title={s} className={cx("h-1.5 w-8 rounded-full", i <= step ? "bg-accent" : "bg-rule")}>
                <span className="sr-only">{s}</span>
              </li>
            ))}
          </ol>
        </div>
        <motion.div key={step} initial={{ opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }} className="grid gap-6">
          {step === 0 && (
            <Step title="Speak, and it’s written" action={<Button kind="primary" onClick={next}>Set it up</Button>}>
              <p className="max-w-[56ch] font-serif text-xl leading-snug">Press a shortcut in any app, say what you mean, and VoiceFlow writes it: tidy, punctuated, and in the form you need.</p>
              <ul className="grid max-w-[60ch] gap-2.5">
                <li>It records only after you press the shortcut or a record button, and always shows when it does.</li>
                <li>Your voice can be transcribed entirely on this computer.</li>
                <li>You don’t need an account.</li>
              </ul>
            </Step>
          )}
          {step === 1 && (
            <Step title="Let’s check your microphone" action={<Button kind="primary" onClick={next}>{heard ? "Continue" : "Continue anyway"}</Button>} back={() => setStep(0)}>
              <MicTest autoStart onHeard={() => setHeard(true)} />
              <p className="text-sm text-soft">This test only measures how loud you are. Nothing is recorded.</p>
            </Step>
          )}
          {step === 2 && (
            <Step title="How should your voice be transcribed?" action={<Button kind="primary" disabled={!canTranscribe} onClick={next}>Continue</Button>} back={() => setStep(1)}>
              <Transcription />
            </Step>
          )}
          {step === 3 && (
            <Step title="Add AI rewriting" action={<Button kind={has_ai ? "primary" : "quiet"} onClick={next}>{has_ai ? "Continue" : "Skip for now"}</Button>} back={() => setStep(2)}>
              <p className="max-w-[60ch]">With an AI provider, VoiceFlow can turn what you say into emails, tickets, notes and translations. Without one it still removes filler words and tidies the text. You can add one later in Settings.</p>
              <ProviderForm kind="llm" />
            </Step>
          )}
          {step === 4 && <TryIt onBack={() => setStep(3)} onFinish={() => void finish()} />}
        </motion.div>
      </div>
    </main>
  );
}

function Step({ title, children, action, back }: { title: string; children: React.ReactNode; action: React.ReactNode; back?: () => void }) {
  return (
    <>
      <h1 className="text-[2.3rem] leading-tight font-medium tracking-[-0.01em]">{title}</h1>
      {children}
      <div className="flex items-center gap-2 pt-2">
        {action}
        {back && (
          <Button kind="plain" onClick={back}>
            Back
          </Button>
        )}
      </div>
    </>
  );
}

function Transcription() {
  const { settings } = useBoot();
  const patch = useApp((s) => s.patch);
  const [own, setOwn] = useState(settings.stt_source === "api");
  return (
    <div className="grid gap-4">
      <label className="flex items-start gap-3">
        <input type="radio" name="how" className="mt-1 size-4 accent-[var(--accent)]" checked={!own} onChange={() => (setOwn(false), void patch({ stt_source: "local" }))} />
        <span>
          <span className="font-semibold">On this computer</span>
          <span className="block text-sm text-soft">Private and free, and works offline. Download one speech model to start. Base suits English on any laptop.</span>
        </span>
      </label>
      {!own && <SpeechModels />}
      <label className="flex items-start gap-3">
        <input type="radio" name="how" className="mt-1 size-4 accent-[var(--accent)]" checked={own} onChange={() => setOwn(true)} />
        <span>
          <span className="font-semibold">Your own service</span>
          <span className="block text-sm text-soft">Uses your API key. Recordings are sent to that service. The best choice for Telugu and for slower computers.</span>
        </span>
      </label>
      {own && <ProviderForm kind="stt" />}
    </div>
  );
}

/** The first real dictation, started with the real global shortcut. */
function TryIt({ onBack, onFinish }: { onBack: () => void; onFinish: () => void }) {
  const { settings, shortcut_error } = useBoot();
  const { session, setOwner } = useApp();
  const [pressed, setPressed] = useState(false);
  const phase = session?.phase ?? "idle";
  useEffect(() => setOwner("dictate"), [setOwner]);
  useEffect(() => {
    if (phase === "recording") setPressed(true);
  }, [phase]);
  const said = phase === "completed" ? session?.outcome?.text : null;
  const keys = plainShortcut(settings.shortcut);
  return (
    <Step title={said ? "That’s all there is to it" : "Try the shortcut"} back={onBack} action={<Button kind={said ? "primary" : "quiet"} onClick={onFinish}>{said ? "Start using VoiceFlow" : "Finish without trying"}</Button>}>
      {!said && <ShortcutField />}
      <div className="grid min-h-40 content-center gap-3 rounded-2xl border border-rule bg-raised px-7 py-5" aria-live="polite">
        {said ? (
          <p className="font-serif text-2xl leading-snug">{said}</p>
        ) : phase === "processing" ? (
          <p className="font-serif text-xl">Transcribing…</p>
        ) : phase === "recording" || phase === "paused" ? (
          <>
            <p className="font-serif text-xl">The shortcut works. Say a sentence, then press {keys} again.</p>
            <RecorderLine session={session} className="h-14" />
          </>
        ) : (
          <p className="font-serif text-xl">
            Press <strong className="font-semibold">{keys}</strong> {pressed ? "to try again." : "now."}
          </p>
        )}
      </div>
      {phase === "error" && session && <SessionError session={session} />}
      {shortcut_error && phase === "idle" && <Notice tone="error">Choose a shortcut that no other app uses. You can also start from the Dictate page.</Notice>}
      {said && (
        <Button kind="plain" className="-ml-3 justify-self-start" onClick={() => void attempt(api.cancel)}>
          Try again
        </Button>
      )}
    </Step>
  );
}
