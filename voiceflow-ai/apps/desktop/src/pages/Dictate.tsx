import { Button, Notice, Select } from "@voiceflow/ui";
import { motion } from "framer-motion";
import { CornerDownLeft, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { api, type Template } from "../api";
import { FixButton, SessionError } from "../components/ErrorNotice";
import { RecorderControls, RecorderLine, stageText } from "../components/Recorder";
import { Workbench } from "../components/Workbench";
import { plainShortcut } from "../format";
import { attempt, useApp, useBoot } from "../store";

export function Dictate() {
  const { settings, speech_goes_to, sends_text_away, llm, shortcut_error } = useBoot();
  const { session, owner, setOwner, go } = useApp();
  // A meeting or document take belongs to its own page.
  const mine = owner === "dictate" || !session;
  const phase = mine ? (session?.phase ?? "idle") : "idle";
  const outcome = mine && phase === "completed" ? session?.outcome : null;
  const initial = useMemo(() => outcome && { text: outcome.text, subject: outcome.subject, mode: outcome.mode, unsupported: outcome.unsupported }, [session?.take, !!outcome]); // eslint-disable-line

  const start = () => {
    setOwner("dictate");
    void attempt(() => api.start());
  };

  return (
    <div className="flex flex-1 flex-col gap-5">
      <DictationOptions />
      {shortcut_error && (
        <Notice tone="error" action={<Button onClick={() => go("settings", "shortcut")}>Change shortcut</Button>}>
          {shortcut_error}
        </Notice>
      )}
      {outcome && initial ? (
        <>
          {outcome.transform_error && (
            <Notice tone="error" action={<FixButton error={outcome.transform_error} />}>
              This is your raw transcript, because rewriting it failed. {outcome.transform_error.message}
            </Notice>
          )}
          {outcome.delivery && <Notice>{outcome.delivery}</Notice>}
          <Workbench
            key={session!.take}
            original={outcome.raw_text}
            initial={initial}
            transcriptionId={outcome.transcription_id}
            actions={
              session?.target && !outcome.delivered ? (
                <Button kind="primary" onClick={() => void attempt(api.insert)}>
                  <CornerDownLeft size={15} /> Insert into {session.target.app}
                </Button>
              ) : undefined
            }
          />
          <div className="flex items-center gap-3 pb-1">
            <RecorderControls session={session} onStart={start} idleLabel="New dictation" />
            <Button kind="plain" onClick={() => void attempt(() => api.retry())}>
              <RotateCcw size={15} /> Transcribe again
            </Button>
          </div>
        </>
      ) : (
        <section className="paper relative flex flex-1 flex-col rounded-2xl border border-rule px-10 pt-12 pb-8 shadow-sheet">
          <div className="max-w-[34ch]">
            <Headline phase={phase} app={session?.target?.app} text={phase === "processing" && session ? stageText(session) : ""} />
          </div>
          <div className="my-auto py-6">
            <RecorderLine session={mine ? session : null} className="h-36" />
          </div>
          {phase === "error" && session && (
            <div className="mb-6">
              <SessionError session={session} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <RecorderControls session={mine ? session : null} onStart={start} />
            {phase === "idle" || phase === "error" ? (
              <p className="text-soft">
                or press <kbd className="rounded-md border border-control/60 bg-raised px-1.5 py-0.5 font-sans text-sm font-semibold text-ink">{plainShortcut(settings.shortcut)}</kbd> in any app
              </p>
            ) : (
              <p className="text-soft">
                <kbd className="font-sans font-semibold text-ink">Esc</kbd> discards the recording
              </p>
            )}
          </div>
          <p className="mt-6 border-t border-rule pt-4 text-sm text-soft">
            {speech_goes_to ? `Your recording is sent to ${speech_goes_to} to be transcribed.` : "Your voice is transcribed on this computer and is not sent anywhere."}
            {sends_text_away && ` The text goes to ${settings.llm_source === "cloud" ? "VoiceFlow Cloud" : (llm?.label ?? "your AI provider")} to be rewritten.`}
          </p>
        </section>
      )}
    </div>
  );
}

function Headline({ phase, app, text }: { phase: string; app?: string; text: string }) {
  const line =
    phase === "recording" ? (app ? `Listening, for ${app}` : "Listening") : phase === "paused" ? "Paused" : phase === "processing" ? text : phase === "error" ? "That didn’t work" : "Say it. It’ll be written.";
  return (
    <motion.h1 key={line.replace(/\d+%/, "")} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-[2.6rem] leading-[1.1] font-medium tracking-[-0.015em]">
      {line}
    </motion.h1>
  );
}

/** What the next dictation becomes. These are the same settings the shortcut uses. */
function DictationOptions() {
  const { catalog, settings, has_ai } = useBoot();
  const patch = useApp((s) => s.patch);
  const [templates, setTemplates] = useState<Template[]>([]);
  useEffect(() => {
    api.templates().then(setTemplates, () => {});
  }, []);
  const known = settings.template_id && templates.some((t) => t.id === settings.template_id);
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
      <label className="flex items-center gap-2">
        <span className="font-semibold whitespace-nowrap">I’m speaking</span>
        <Select className="!w-auto !py-1.5" value={settings.input_language} onChange={(e) => void patch({ input_language: e.target.value })}>
          <option value="auto">Any language</option>
          {catalog.languages.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex items-center gap-2">
        <span className="font-semibold whitespace-nowrap">Write it as</span>
        <Select
          className="!w-auto !py-1.5"
          value={known ? `t:${settings.template_id}` : settings.mode}
          onChange={(e) => {
            const v = e.target.value;
            void patch(v.startsWith("t:") ? { template_id: v.slice(2) } : { mode: v, template_id: null });
          }}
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
        </Select>
      </label>
      <label className="flex items-center gap-2">
        <span className="font-semibold whitespace-nowrap">In</span>
        <Select className="!w-auto !py-1.5" value={settings.target_language} disabled={!has_ai} onChange={(e) => void patch({ target_language: e.target.value })}>
          <option value="">The language I speak</option>
          {catalog.languages.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </Select>
      </label>
    </div>
  );
}
