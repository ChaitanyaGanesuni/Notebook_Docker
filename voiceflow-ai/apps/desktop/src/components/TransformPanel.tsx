import { Button, Field, ModeGlyph, SPRING, TextArea, cx } from "@voiceflow/ui";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState } from "react";
import { api, toError, type AppError, type Mode, type Template, type TransformOutput } from "../api";
import { languageLabel } from "../format";
import { useApp, useBoot } from "../store";
import { FixButton } from "./ErrorNotice";
import { Token } from "./Token";

/** Turns text into another form. The source is always what was said, so results do not drift. */
export function TransformPanel({
  source,
  transcriptionId = null,
  current,
  onResult,
  onBusy,
}: {
  source: string;
  transcriptionId?: string | null;
  current: string | null;
  onResult: (out: TransformOutput, mode: string) => void;
  onBusy?: (busy: boolean) => void;
}) {
  const { catalog, settings, has_ai } = useBoot();
  const go = useApp((s) => s.go);
  const [tone, setTone] = useState(settings.tone);
  const [length, setLength] = useState(settings.length);
  const [target, setTarget] = useState(settings.target_language);
  const [custom, setCustom] = useState(settings.custom_instructions);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [error, setError] = useState<AppError | null>(null);

  useEffect(() => {
    api.templates().then(setTemplates, () => setTemplates([]));
  }, []);

  const groups = useMemo(() => {
    const m = new Map<string, Mode[]>();
    for (const mode of catalog.modes) if (mode.id !== "custom") m.set(mode.group, [...(m.get(mode.group) ?? []), mode]);
    return [...m];
  }, [catalog]);

  const run = async (key: string, mode: string, instructions: string | null) => {
    const translates = catalog.modes.find((m) => m.id === mode)?.translates;
    setRunning(key);
    onBusy?.(true);
    setError(null);
    try {
      const out = await api.transform({ mode, text: source, tone, length, target_language: target || (translates ? "en" : null), instructions }, transcriptionId);
      onResult(out, mode);
    } catch (e) {
      setError(toError(e));
    } finally {
      setRunning(null);
      onBusy?.(false);
    }
  };

  const empty = !source.trim();
  const locked = (m: Mode) => m.needs_ai && !has_ai && m.id !== "clean";
  const off = empty || running !== null;
  const name = (list: { id: string; label: string }[], id: string) => (list.find((x) => x.id === id)?.label ?? id).toLowerCase();
  return (
    <aside aria-label="Transform" className="grid content-start gap-5">
      <p className="font-serif text-[1.7rem] leading-[1.18] tracking-[-0.018em]">
        Turn it into something{" "}
        <Token label="Tone" value={tone} shown={name(catalog.tones, tone)} disabled={!has_ai} onChange={setTone}>
          {catalog.tones.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Token>
        ,{" "}
        <Token label="Length" value={length} shown={name(catalog.lengths, length)} disabled={!has_ai} onChange={setLength}>
          {catalog.lengths.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </Token>
        , in{" "}
        <Token label="Write it in" value={target} shown={target ? languageLabel(catalog, target) : "the same language"} disabled={!has_ai} onChange={setTarget}>
          <option value="">The language I spoke</option>
          {catalog.languages.map((l) => (
            <option key={l.id} value={l.id}>
              {l.label}
            </option>
          ))}
        </Token>
        .
      </p>
      {!has_ai && (
        <div className="grid justify-items-start gap-2.5 rounded-2xl bg-accent-wash p-4 text-sm">
          <p>Clean up and Raw transcript work without AI. The other forms need an AI provider.</p>
          <Button onClick={() => go("settings", "providers")}>Connect one</Button>
        </div>
      )}
      {error && (
        <div role="alert" className="rise grid justify-items-start gap-2.5 rounded-2xl bg-voice-wash p-4 text-sm">
          {error.message}
          <FixButton error={error} />
        </div>
      )}
      {groups.map(([group, modes]) => (
        <section key={group}>
          <h3 className="pb-2 font-sans text-sm font-semibold tracking-normal text-soft">{group}</h3>
          <div className="-mx-1.5 grid grid-cols-3 gap-1">
            {modes.map((m) => (
              <Tile key={m.id} glyph={m.id} title={m.description} label={m.label} active={current === m.id} running={running === m.id} disabled={off || locked(m)} onClick={() => void run(m.id, m.id, null)} />
            ))}
          </div>
        </section>
      ))}
      {templates.length > 0 && (
        <section>
          <h3 className="pb-2 font-sans text-sm font-semibold tracking-normal text-soft">Your templates</h3>
          <div className="-mx-1.5 grid grid-cols-3 gap-1">
            {templates.map((t) => (
              <Tile key={t.id} glyph={t.mode} title={t.instructions} label={t.name} active={false} running={running === t.id} disabled={off || !has_ai} onClick={() => void run(t.id, t.mode, t.instructions)} />
            ))}
          </div>
        </section>
      )}
      <Field label="Your own instructions">
        {(p) => <TextArea {...p} rows={3} value={custom} maxLength={4000} placeholder="For example: write it as a release note with a one-line title" onChange={(e) => setCustom(e.target.value)} />}
      </Field>
      <Button className="justify-self-start" busy={running === "custom"} disabled={off || !has_ai || !custom.trim()} onClick={() => void run("custom", "custom", custom)}>
        Follow instructions
      </Button>
    </aside>
  );
}

function Tile({ glyph, label, title, active, running, disabled, onClick }: { glyph: string; label: string; title: string; active: boolean; running: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      aria-busy={running || undefined}
      disabled={disabled}
      onClick={onClick}
      className={cx("group relative grid content-start justify-items-center gap-1.5 rounded-2xl px-1 pt-3 pb-2.5 text-center text-[0.81rem] leading-tight transition-colors duration-200 enabled:hover:bg-accent-wash/70 disabled:cursor-default", disabled && !running && "opacity-45")}
    >
      {active && <motion.span layoutId="chosen-form" transition={SPRING} className="absolute inset-0 rounded-2xl bg-accent-wash ring-1 ring-accent/35 ring-inset" />}
      <motion.span className="relative" animate={running ? { y: [0, -7, 0], rotate: [0, -4, 0] } : { y: 0, rotate: 0 }} transition={running ? { duration: 0.9, repeat: Infinity, ease: "easeInOut" } : SPRING}>
        <ModeGlyph mode={glyph} className="drop-shadow-sm transition-transform duration-300 ease-out group-enabled:group-hover:-translate-y-1 group-enabled:group-hover:-rotate-3" />
      </motion.span>
      <span className={cx("relative line-clamp-2", active && "font-semibold")}>{label}</span>
    </button>
  );
}
