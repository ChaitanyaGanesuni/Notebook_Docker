import { Button, Field, Select, Spinner, TextArea, cx } from "@voiceflow/ui";
import { useEffect, useMemo, useState } from "react";
import { api, toError, type AppError, type Mode, type Template, type TransformOutput } from "../api";
import { useApp, useBoot } from "../store";
import { FixButton } from "./ErrorNotice";

/** Turns text into another form. The source is always what was said, so results do not drift. */
export function TransformPanel({
  source,
  transcriptionId = null,
  current,
  onResult,
}: {
  source: string;
  transcriptionId?: string | null;
  current: string | null;
  onResult: (out: TransformOutput, mode: string) => void;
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
    setError(null);
    try {
      const out = await api.transform({ mode, text: source, tone, length, target_language: target || (translates ? "en" : null), instructions }, transcriptionId);
      onResult(out, mode);
    } catch (e) {
      setError(toError(e));
    } finally {
      setRunning(null);
    }
  };

  const empty = !source.trim();
  const locked = (m: Mode) => m.needs_ai && !has_ai && m.id !== "clean";
  return (
    <aside aria-label="Transform" className="grid content-start gap-5">
      <h2 className="text-lg">Turn it into</h2>
      {!has_ai && (
        <div className="grid justify-items-start gap-2 rounded-lg bg-accent-wash p-3 text-sm">
          <p>Clean up and Raw transcript work without AI. The other forms need an AI provider.</p>
          <Button onClick={() => go("settings", "providers")}>Connect one</Button>
        </div>
      )}
      {error && (
        <div role="alert" className="grid justify-items-start gap-2 rounded-lg bg-voice-wash p-3 text-sm">
          {error.message}
          <FixButton error={error} />
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <Field label="Tone">{(p) => <Select {...p} value={tone} onChange={(e) => setTone(e.target.value)}>{catalog.tones.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>}</Field>
        <Field label="Length">{(p) => <Select {...p} value={length} onChange={(e) => setLength(e.target.value)}>{catalog.lengths.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select>}</Field>
      </div>
      <Field label="Write it in">
        {(p) => (
          <Select {...p} value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">The language I spoke</option>
            {catalog.languages.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </Select>
        )}
      </Field>
      {groups.map(([group, modes]) => (
        <section key={group} className="grid gap-0.5">
          <h3 className="px-2.5 pb-1 font-sans text-sm font-semibold text-soft">{group}</h3>
          {modes.map((m) => (
            <Row key={m.id} title={m.description} label={m.label} active={current === m.id} running={running === m.id} disabled={empty || running !== null || locked(m)} onClick={() => void run(m.id, m.id, null)} />
          ))}
        </section>
      ))}
      {templates.length > 0 && (
        <section className="grid gap-0.5">
          <h3 className="px-2.5 pb-1 font-sans text-sm font-semibold text-soft">Your templates</h3>
          {templates.map((t) => (
            <Row key={t.id} title={t.instructions} label={t.name} active={false} running={running === t.id} disabled={empty || running !== null || !has_ai} onClick={() => void run(t.id, t.mode, t.instructions)} />
          ))}
        </section>
      )}
      <Field label="Your own instructions">
        {(p) => <TextArea {...p} rows={3} value={custom} maxLength={4000} placeholder="For example: write it as a release note with a one-line title" onChange={(e) => setCustom(e.target.value)} />}
      </Field>
      <Button className="justify-self-start" busy={running === "custom"} disabled={empty || running !== null || !has_ai || !custom.trim()} onClick={() => void run("custom", "custom", custom)}>
        Follow instructions
      </Button>
    </aside>
  );
}

function Row({ label, title, active, running, disabled, onClick }: { label: string; title: string; active: boolean; running: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      aria-pressed={active}
      aria-busy={running || undefined}
      disabled={disabled}
      onClick={onClick}
      className={cx(
        "flex min-h-8 items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-left text-sm transition enabled:hover:bg-accent-wash disabled:cursor-default",
        disabled && !running && "text-soft/70",
        active && "bg-accent-wash font-semibold",
      )}
    >
      {label}
      {running && <Spinner />}
    </button>
  );
}
