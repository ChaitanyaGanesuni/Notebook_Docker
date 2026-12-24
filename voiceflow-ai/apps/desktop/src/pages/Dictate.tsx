import { Button, Notice, Scene, Sun, cx, type RidgeMode } from "@voiceflow/ui";
import { AnimatePresence, motion } from "framer-motion";
import { Copy, CornerDownLeft, Laptop, Mic, Pause, Play, RotateCcw, Send, Square, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { api, levels, type Session, type Template } from "../api";
import { FixButton, SessionError } from "../components/ErrorNotice";
import { stageText, useElapsed } from "../components/Recorder";
import { Sheet } from "../components/Sheet";
import { Keys, Token } from "../components/Token";
import { Workbench } from "../components/Workbench";
import { clock, languageLabel, splitSubject } from "../format";
import { attempt, useApp, useBoot } from "../store";

/** Where the sun stands in each phase, as parts of the window, and how large it is. */
const SKY: Record<string, { mode: RidgeMode; horizon: number; x: number; y: number; size: number }> = {
  idle: { mode: "idle", horizon: 0.63, x: 0.73, y: 0.45, size: 1 },
  recording: { mode: "live", horizon: 0.7, x: 0.73, y: 0.4, size: 1.08 },
  paused: { mode: "paused", horizon: 0.7, x: 0.73, y: 0.43, size: 1 },
  processing: { mode: "working", horizon: 0.66, x: 0.73, y: 0.5, size: 0.94 },
  error: { mode: "flat", horizon: 0.72, x: 0.73, y: 0.52, size: 0.9 },
  completed: { mode: "flat", horizon: 0.096, x: 0.84, y: 0.094, size: 0.45 },
};
const SUN = 168;

export function Dictate() {
  const { shortcut_error } = useBoot();
  const { session, owner, setOwner, go } = useApp();
  // A meeting or document take belongs to its own page.
  const mine = owner === "dictate" || !session;
  const phase = mine ? (session?.phase ?? "idle") : "idle";
  const outcome = mine && phase === "completed" ? session?.outcome : null;
  const initial = useMemo(() => outcome && { text: outcome.text, subject: outcome.subject, mode: outcome.mode, unsupported: outcome.unsupported }, [session?.take, !!outcome]); // eslint-disable-line
  const sky = SKY[phase]!;
  const live = phase === "recording" || phase === "paused";
  // While the words are being found, the sun sets as the work progresses.
  const set = phase === "processing" ? (session?.stage === "transcribing" ? (session.progress || 0) * 0.2 : 0.24) : 0;

  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setSize({ w: e!.contentRect.width, h: e!.contentRect.height }));
    if (box.current) o.observe(box.current);
    return () => o.disconnect();
  }, []);

  const press = () => {
    if (live) return void attempt(api.stop);
    setOwner("dictate");
    void attempt(() => api.start());
  };
  const label = live ? "Stop" : phase === "completed" ? "New dictation" : "Start dictating";
  const Icon = live ? Square : Mic;

  return (
    <div ref={box} className="h-full">
      <Scene
        source={levels}
        mode={sky.mode}
        horizon={sky.horizon}
        origin={sky.x}
        scale={phase === "completed" ? 0.36 : 1}
        ground={104}
        className="h-full"
        middle={
          <motion.div
            className="absolute top-0 left-0 z-[1]"
            initial={false}
            animate={{ x: size.w * sky.x - SUN / 2, y: size.h * (sky.y + set) - SUN / 2, scale: sky.size }}
            transition={size.w ? { type: "spring", stiffness: 60, damping: 17, mass: 1 } : { duration: 0 }}
          >
            <Sun size={SUN} live={live} aria-label={label} title={label} disabled={phase === "processing"} onClick={press}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={label} initial={{ scale: 0.3, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: phase === "processing" ? 0 : 1, rotate: 0 }} exit={{ scale: 0.3, opacity: 0 }}>
                  <Icon size={live ? 46 : 58} strokeWidth={1.6} fill={live ? "currentColor" : "none"} />
                </motion.span>
              </AnimatePresence>
            </Sun>
          </motion.div>
        }
      >
        <h1 className="sr-only">Dictate</h1>
        {!outcome && (
          <div className="absolute inset-0 z-[4] pointer-events-none">
            <div className="pointer-events-auto absolute top-[15.5%] left-[max(4vw,2rem)] max-w-[min(34rem,54%)]">
              <Words phase={phase} session={session} />
            </div>
            <AnimatePresence>{live && <Beside key="beside" session={session!} x={size.w * sky.x} y={size.h * sky.y} />}</AnimatePresence>
            <div className="pointer-events-auto absolute inset-x-[max(4vw,2rem)] bottom-6 grid gap-4">
              {shortcut_error && (
                <Notice tone="error" action={<Button onClick={() => go("settings", "shortcut")}>Change shortcut</Button>}>
                  {shortcut_error}
                </Notice>
              )}
              {phase === "error" && session && <SessionError session={session} />}
              <Ground phase={phase} />
            </div>
          </div>
        )}
        <AnimatePresence>
          {outcome && initial && session && (
            <Sheet key={session.take} className="!top-[104px]">
              <Workbench
                fresh
                original={outcome.raw_text}
                initial={initial}
                transcriptionId={outcome.transcription_id}
                header={
                  <>
                    {outcome.transform_error && (
                      <Notice tone="error" action={<FixButton error={outcome.transform_error} />}>
                        This is your raw transcript, because rewriting it failed. {outcome.transform_error.message}
                      </Notice>
                    )}
                    {outcome.delivery && <Notice>{outcome.delivery}</Notice>}
                  </>
                }
                actions={
                  session.target && !outcome.delivered ? (
                    <Button kind="primary" onClick={() => void attempt(api.insert)}>
                      <CornerDownLeft size={15} /> Insert into {session.target.app}
                    </Button>
                  ) : undefined
                }
                more={
                  <Button kind="plain" onClick={() => void attempt(() => api.retry())}>
                    <RotateCcw size={15} /> Transcribe again
                  </Button>
                }
              />
            </Sheet>
          )}
        </AnimatePresence>
      </Scene>
    </div>
  );
}

const swap = { initial: { opacity: 0, y: 18 }, animate: { opacity: 1, y: 0 }, exit: { opacity: 0, y: -14, transition: { duration: 0.16 } } };

function Words({ phase, session }: { phase: string; session: Session | null }) {
  const elapsed = useElapsed(session);
  const big = "font-serif text-[clamp(2.6rem,5vw,3.7rem)] leading-[1.08] tracking-[-0.025em]";
  const group = phase === "recording" || phase === "paused" ? "live" : phase;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={group} {...swap} transition={{ type: "spring", stiffness: 240, damping: 26 }}>
        {group === "live" ? (
          <>
            <p className="font-serif text-[clamp(5rem,11vw,8.5rem)] leading-[0.9] font-light tracking-[-0.05em] tabular-nums" aria-label="Recording time">
              {clock(elapsed)}
            </p>
            <p className="mt-5 font-serif text-2xl italic" role="status">
              {phase === "paused" ? "Paused" : session?.target ? `Listening, for ${session.target.app}` : "Listening"}
            </p>
          </>
        ) : group === "processing" && session ? (
          <Progress session={session} className={big} />
        ) : group === "error" ? (
          <p className={big}>That didn’t work.</p>
        ) : (
          <Sentence className={big} />
        )}
      </motion.div>
    </AnimatePresence>
  );
}

function Progress({ session, className }: { session: Session; className: string }) {
  const steps = ["transcribing", "transforming", "inserting"];
  const { settings } = useBoot();
  const at = steps.indexOf(session.stage ?? "transcribing");
  const lines = ["Finding your words", settings.mode === "raw" ? "Checking your spellings" : "Writing it out", session.target ? `Taking it to ${session.target.app}` : ""];
  return (
    <div className={className}>
      <span className="sr-only" role="status">
        {stageText(session)}
      </span>
      {lines.slice(0, Math.max(at, 0) + 1).map(
        (l, i) =>
          l && (
            <motion.p key={l} aria-hidden="true" initial={{ opacity: 0, y: 18 }} animate={{ opacity: i === at ? 1 : 0.35, y: 0 }}>
              {l}
            </motion.p>
          ),
      )}
      {session.stage === "transcribing" && session.progress > 0 && <p className="mt-4 font-sans text-base tracking-normal tabular-nums">{Math.round(session.progress * 100)}% of the recording</p>}
    </div>
  );
}

/** Pause and discard come out from behind the sun. */
function Beside({ session, x, y }: { session: Session; x: number; y: number }) {
  const say = useApp((s) => s.say);
  const paused = session.phase === "paused";
  const items = [
    { label: paused ? "Resume" : "Pause", icon: paused ? Play : Pause, act: paused ? api.resume : api.pause, dx: -1 },
    { label: "Discard recording", icon: X, act: () => api.cancel().then(() => say("Recording discarded")), dx: 1 },
  ];
  return items.map(({ label, icon: Icon, act, dx }) => (
    <motion.button
      key={dx}
      type="button"
      aria-label={label}
      title={label}
      onClick={() => void attempt(act)}
      initial={{ x: x - 26, y: y - 26, scale: 0.4, opacity: 0 }}
      animate={{ x: x - 26 + dx * 158, y: y - 26, scale: 1, opacity: 1 }}
      exit={{ x: x - 26, scale: 0.4, opacity: 0 }}
      whileHover={{ scale: 1.1 }}
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 210, damping: 20 }}
      className="pointer-events-auto absolute top-0 left-0 grid size-[52px] place-items-center rounded-full bg-raised text-ink shadow-lift"
    >
      <Icon size={21} />
    </motion.button>
  ));
}

/** What stands on the nearest hill: the shortcut, where the voice goes, and the last text. */
function Ground({ phase }: { phase: string }) {
  const { settings, speech_goes_to, sends_text_away, llm } = useBoot();
  const live = phase === "recording" || phase === "paused";
  const Where = speech_goes_to ? Send : Laptop;
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4 text-hill-ink">
      <div className="grid gap-3">
        <p className="flex items-center gap-3 font-semibold">
          {phase === "processing" ? (
            <button type="button" onClick={() => void attempt(api.cancel)} className="rounded-full bg-hill-ink/15 px-5 py-2 text-sm ring-1 ring-hill-ink/25 transition ring-inset hover:bg-hill-ink/25 active:scale-95">
              Cancel
            </button>
          ) : (
            <>
              <Keys shortcut={live ? "Esc" : settings.shortcut} />
              {live ? "discards the recording" : "works in every app"}
            </>
          )}
        </p>
        <p className="flex max-w-[62ch] items-start gap-2 text-sm text-hill-soft">
          <Where size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>
            {speech_goes_to ? `Your recording is sent to ${speech_goes_to} to be transcribed.` : "Your voice is transcribed on this computer and is not sent anywhere."}
            {sends_text_away && ` The text goes to ${settings.llm_source === "cloud" ? "VoiceFlow Cloud" : (llm?.label ?? "your AI provider")} to be rewritten.`}
          </span>
        </p>
      </div>
      {phase === "idle" && <Last />}
    </div>
  );
}

/** The last dictation, one click from the clipboard. */
function Last() {
  const { dataVersion, say, go } = useApp();
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    api.transcriptions("", 0).then((l) => setText(l?.[0]?.final_text ?? null), () => {});
  }, [dataVersion]);
  if (!text) return null;
  return (
    <div className="rise flex max-w-88 items-center gap-1 rounded-full bg-hill-ink/10 p-1 pl-4 text-sm ring-1 ring-hill-ink/15 ring-inset">
      <button type="button" className="min-w-0 truncate text-left" title="Open history" onClick={() => go("history")}>
        <span className="text-hill-soft">Last </span>
        {splitSubject(text).subject ?? text}
      </button>
      <button type="button" aria-label="Copy the last text" title="Copy the last text" onClick={() => void attempt(() => api.copy(text)).then(() => say("Copied"))} className="grid size-8 shrink-0 place-items-center rounded-full transition hover:bg-hill-ink/15 active:scale-90">
        <Copy size={15} />
      </button>
    </div>
  );
}

/** What the next dictation becomes, as a sentence. These are the same settings the shortcut uses. */
function Sentence({ className }: { className: string }) {
  const { catalog, settings, has_ai } = useBoot();
  const patch = useApp((s) => s.patch);
  const [templates, setTemplates] = useState<Template[]>([]);
  useEffect(() => {
    api.templates().then(setTemplates, () => {});
  }, []);
  const template = templates.find((t) => t.id === settings.template_id);
  const mode = catalog.modes.find((m) => m.id === settings.mode);
  // A translation always has a target. English is the default.
  const target = settings.target_language || (!template && mode?.translates ? "en" : "");
  return (
    <p className={cx(className, "font-normal")}>
      Speak{" "}
      <Token label="I’m speaking" value={settings.input_language} shown={settings.input_language === "auto" ? "any language" : languageLabel(catalog, settings.input_language)} onChange={(v) => void patch({ input_language: v })}>
        <option value="auto">Any language</option>
        {catalog.languages.map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </Token>
      ,<br />
      get{" "}
      <Token
        label="Write it as"
        value={template ? `t:${template.id}` : settings.mode}
        shown={template ? template.name : (mode?.phrase ?? settings.mode)}
        onChange={(v) => void patch(v.startsWith("t:") ? { template_id: v.slice(2) } : { mode: v, template_id: null })}
      >
        {catalog.modes
          .filter((m) => m.id !== "custom" || settings.custom_instructions.trim())
          .map((m) => (
            <option key={m.id} value={m.id} disabled={m.needs_ai && !has_ai && m.id !== "clean"}>
              {m.label}
            </option>
          ))}
        {templates.length > 0 && (
          <optgroup label="Your templates">
            {templates.map((t) => (
              <option key={t.id} value={`t:${t.id}`} disabled={!has_ai}>
                {t.name}
              </option>
            ))}
          </optgroup>
        )}
      </Token>
      <br />
      in{" "}
      <Token label="In" value={target} shown={target ? languageLabel(catalog, target) : "the same language"} disabled={!has_ai} onChange={(v) => void patch({ target_language: v })}>
        {!(mode?.translates && !template) && <option value="">The language I speak</option>}
        {catalog.languages.map((l) => (
          <option key={l.id} value={l.id}>
            {l.label}
          </option>
        ))}
      </Token>
      .
    </p>
  );
}
