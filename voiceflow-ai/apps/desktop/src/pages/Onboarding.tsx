import { Button, InkText, Mark, Notice, Scene, cx } from "@voiceflow/ui";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useState } from "react";
import { api, levels } from "../api";
import { SessionError } from "../components/ErrorNotice";
import { MicTest } from "../components/MicTest";
import { ProviderForm } from "../components/ProviderForm";
import { sceneMode } from "../components/Recorder";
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
  const onHeard = useCallback(() => setHeard(true), []);
  const canTranscribe = settings.stt_source === "local" ? models.some((m) => m.id === settings.local_model && m.installed) : !!stt;
  const next = () => setStep((s) => s + 1);
  const finish = async () => {
    await api.cancel().catch(() => {});
    if (await patch({ onboarded: true })) await refresh();
  };

  const { session } = useApp();
  const [listening, setListening] = useState(false);
  const mode = step === 1 && listening ? "live" : step === 4 ? sceneMode(session) : "idle";
  const live = mode === "live";
  const done = step === 4 && session?.phase === "completed";

  return (
    // Setting up is a sunrise: each finished step lifts the sun.
    <Scene
      source={levels}
      mode={mode}
      horizon={step ? 0.7 : 0.62}
      origin={0.8}
      ground={step ? 0 : 60}
      className="h-full"
      middle={
        <motion.span
          className="sun !absolute left-[80%] z-[1] size-44 -translate-1/2"
          data-live={live ? "" : undefined}
          initial={{ top: "92%" }}
          animate={{ top: done ? "24%" : `${60 - step * 7.5}%` }}
          transition={{ type: "spring", stiffness: 28, damping: 13 }}
          aria-hidden="true"
        />
      }
    >
      <main className="absolute inset-0 z-[4] overflow-y-auto">
        <header className="flex items-center gap-2.5 px-[max(4vw,2rem)] pt-6">
          <Mark size={32} className="text-accent" />
          <span className="font-serif text-xl font-semibold tracking-[-0.02em]">VoiceFlow</span>
          <ol className="ml-6 flex items-center gap-2" aria-label="Setup steps">
            {STEPS.map((s, i) => (
              <li key={s} aria-current={i === step ? "step" : undefined} title={s} className={cx("h-2 rounded-full transition-all duration-500 ease-out", i === step ? "w-9 bg-accent" : i < step ? "w-2 bg-accent" : "w-2 bg-ink/20")}>
                <span className="sr-only">{s}</span>
              </li>
            ))}
          </ol>
        </header>
        <AnimatePresence mode="wait" initial={false}>
          {step === 0 ? (
            <motion.div key="hello" exit={{ opacity: 0, y: -30, transition: { duration: 0.2 } }} className="max-w-[46rem] px-[max(4vw,2rem)] pt-[9vh]">
              <h1 className="rise text-[clamp(3.6rem,8vw,6.2rem)] leading-[0.98] font-normal tracking-[-0.04em]">
                Speak, and
                <br />
                it’s <em className="text-accent">written</em>
              </h1>
              <p className="rise mt-6 max-w-[42ch] font-serif text-[1.45rem] leading-snug" style={{ "--i": 3 } as React.CSSProperties}>
                Press a shortcut in any app and say what you mean. VoiceFlow writes it, tidy and in the form you need.
              </p>
              <div className="rise mt-8" style={{ "--i": 6 } as React.CSSProperties}>
                <Button kind="primary" className="min-h-13 !px-8 !text-base" onClick={next}>
                  Set it up
                </Button>
              </div>
              <ul className="rise fixed inset-x-[max(4vw,2rem)] bottom-6 flex flex-wrap gap-x-8 gap-y-1 text-sm text-hill-ink" style={{ "--i": 9 } as React.CSSProperties}>
                <li>Records only when you ask it to, and always shows it</li>
                <li>Can work entirely on this computer</li>
                <li>No account needed</li>
              </ul>
            </motion.div>
          ) : (
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 60 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -24, transition: { duration: 0.16 } }}
              transition={{ type: "spring", stiffness: 150, damping: 21 }}
              className="paper mx-[max(4vw,2rem)] mt-7 mb-8 grid max-w-[37rem] gap-6 rounded-[2rem] px-9 py-8 shadow-lift"
            >
              {step === 1 && (
                <Step title="Let’s check your microphone" action={<Button kind="primary" onClick={next}>{heard ? "Continue" : "Continue anyway"}</Button>} back={() => setStep(0)}>
                  <MicTest autoStart onHeard={onHeard} onListening={setListening} />
                  <p className="text-sm text-soft">This test only measures how loud you are. Nothing is recorded.</p>
                </Step>
              )}
              {step === 2 && (
                <Step title="Where should your voice become text?" action={<Button kind="primary" disabled={!canTranscribe} onClick={next}>Continue</Button>} back={() => setStep(1)}>
                  <Transcription />
                </Step>
              )}
              {step === 3 && (
                <Step title="Add AI rewriting" action={<Button kind={has_ai ? "primary" : "quiet"} onClick={next}>{has_ai ? "Continue" : "Skip for now"}</Button>} back={() => setStep(2)}>
                  <p>With an AI provider, VoiceFlow can turn what you say into emails, tickets, notes and translations. Without one it still removes filler words and tidies the text. You can add one later in Settings.</p>
                  <ProviderForm kind="llm" />
                </Step>
              )}
              {step === 4 && <TryIt onBack={() => setStep(3)} onFinish={() => void finish()} />}
            </motion.div>
          )}
        </AnimatePresence>
      </main>
    </Scene>
  );
}

function Step({ title, children, action, back }: { title: string; children: React.ReactNode; action: React.ReactNode; back?: () => void }) {
  return (
    <>
      <h1 className="text-[2.6rem] leading-[1.06] tracking-[-0.025em]">{title}</h1>
      {children}
      <div className="flex items-center gap-2 pt-1 [&>button]:min-h-11 [&>button]:!px-6">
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
      <label className="flex items-start gap-3.5">
        <input type="radio" name="how" className="tick" checked={!own} onChange={() => (setOwn(false), void patch({ stt_source: "local" }))} />
        <span>
          <span className="font-semibold">On this computer</span>
          <span className="block text-sm text-soft">Private and free, and works offline. Download one speech model to start. Base suits English on any laptop.</span>
        </span>
      </label>
      {!own && <SpeechModels />}
      <label className="flex items-start gap-3.5">
        <input type="radio" name="how" className="tick" checked={own} onChange={() => setOwn(true)} />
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
      <div className="grid min-h-28 content-center gap-3" aria-live="polite">
        {said ? (
          <InkText text={said} className="font-serif text-[1.7rem] leading-snug" />
        ) : phase === "processing" ? (
          <p className="font-serif text-2xl italic">Finding your words</p>
        ) : phase === "recording" || phase === "paused" ? (
          <p className="font-serif text-2xl leading-snug">The shortcut works. Say a sentence, then press {keys} again.</p>
        ) : (
          <p className="font-serif text-2xl leading-snug">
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
