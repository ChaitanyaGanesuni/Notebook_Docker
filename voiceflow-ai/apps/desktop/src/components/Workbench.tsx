import { Button, IconButton, InkText, Notice, Segmented, compareWords, cx, inkTime, type Piece } from "@voiceflow/ui";
import { Copy, Download, FileText, Redo2, Undo2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, toError, type Segment, type TransformOutput } from "../api";
import { clock, joinSubject, modeLabel, plural, titleFrom, words } from "../format";
import { attempt, useApp, useBoot } from "../store";
import { exportText } from "./exporting";
import { TransformPanel } from "./TransformPanel";
import { useUndo } from "./useUndo";

export interface Version {
  text: string;
  subject: string | null;
  mode: string;
  unsupported: string[];
  shortened?: boolean;
}

type View = "result" | "compare" | "timeline";

/** Shows what was said next to what was written, and lets the user edit, transform, undo and save. */
export function Workbench({
  original,
  initial,
  transcriptionId,
  segments = [],
  documentKind = "document",
  header,
  actions,
  more,
  fresh = false,
}: {
  original: string;
  initial: Version;
  transcriptionId: string | null;
  segments?: Segment[];
  documentKind?: string;
  header?: ReactNode;
  actions?: ReactNode;
  more?: ReactNode;
  /** The text has only just been written, so it appears word by word. */
  fresh?: boolean;
}) {
  const { catalog } = useBoot();
  const say = useApp((s) => s.say);
  const go = useApp((s) => s.go);
  const { value: v, set, undo, redo, canUndo, canRedo } = useUndo<Version>(initial);
  const [view, setView] = useState<View>("result");
  const [saveError, setSaveError] = useState<string | null>(null);
  const stored = useRef(initial);
  const [writing, setWriting] = useState(false);
  const [inking, setInking] = useState(fresh);
  useEffect(() => {
    if (!inking) return;
    const t = setTimeout(() => setInking(false), inkTime(v.text));
    return () => clearTimeout(t);
  }, [inking]); // eslint-disable-line react-hooks/exhaustive-deps
  const full = joinSubject(v.subject, v.text);

  // Edits save themselves, after a pause and when the page closes.
  const pending = useRef<(() => Promise<void>) | null>(null);
  useEffect(() => {
    pending.current = null;
    if (!transcriptionId || v === stored.current) return;
    const store = async () => {
      pending.current = null;
      try {
        await api.updateTranscription(transcriptionId, full, v.mode);
        stored.current = v;
        setSaveError(null);
      } catch (e) {
        setSaveError(toError(e).message);
      }
    };
    pending.current = store;
    const t = setTimeout(() => void store(), 700);
    return () => clearTimeout(t);
  }, [v, full, transcriptionId]);
  useEffect(() => () => void pending.current?.(), []);

  const accept = (out: TransformOutput, mode: string) => {
    set({ text: out.text, subject: out.subject, mode, unsupported: out.unsupported, shortened: out.shortened });
    setInking(true);
    if (view === "timeline") setView("result");
  };

  const keys = (e: React.KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) (e.preventDefault(), undo());
    else if (k === "y" || (k === "z" && e.shiftKey)) (e.preventDefault(), redo());
  };

  const saveAsDocument = () =>
    attempt(async () => {
      const doc = await api.saveDocument({ id: null, title: v.subject || titleFrom(v.text), content: full, kind: documentKind });
      useApp.setState({ openDocument: doc.id });
      go("documents");
    });

  const views: { id: View; label: string }[] = [
    { id: "result", label: modeLabel(catalog, v.mode) },
    { id: "compare", label: "Compare" },
  ];
  if (segments.length > 1) views.push({ id: "timeline", label: "With times" });

  const sheet = "paper rounded-3xl border border-rule";
  const prose = "font-serif text-[1.19rem] leading-[1.68]";
  return (
    <div className="grid flex-1 gap-x-7 gap-y-6 md:min-h-0 md:grid-cols-[minmax(0,1fr)_15.5rem] lg:gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]">
      <div className="flex min-h-0 min-w-0 flex-col gap-4" onKeyDown={keys}>
        {header}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented label="View" value={view} options={views} onChange={setView} />
          <div className="flex items-center">
            <span className="mr-2 text-sm text-soft tabular-nums">{plural(words(v.text), "word")}</span>
            <IconButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
              <Undo2 size={18} />
            </IconButton>
            <IconButton label="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
              <Redo2 size={18} />
            </IconButton>
          </div>
        </div>
        {v.unsupported.length > 0 && (
          <Notice tone="check">
            Check {v.unsupported.map((u) => `“${u}”`).join(", ")}. {v.unsupported.length === 1 ? "It appears" : "They appear"} in the result, but you didn’t say {v.unsupported.length === 1 ? "it" : "them"}.
          </Notice>
        )}
        {v.shortened && <Notice tone="check">Some of what you said may be missing here. Open Compare to check.</Notice>}
        {saveError && <Notice tone="error">Your last edit is not saved. {saveError}</Notice>}
        {view === "compare" ? (
          <Compare original={original} text={v.text} label={modeLabel(catalog, v.mode)} className={cx(sheet, prose)} />
        ) : view === "timeline" ? (
          <section className={cx(sheet, "min-h-72 flex-1 overflow-y-auto bg-raised p-7")}>
            <ol className="grid gap-4">
              {segments.map((s, i) => (
                <li key={s.start_ms} className={cx("rise grid grid-cols-[3.5rem_1fr] gap-4", prose)} style={{ "--i": i } as React.CSSProperties}>
                  <time className="pt-1 font-sans text-sm text-accent tabular-nums">{clock(s.start_ms)}</time>
                  <span className="select-text">{s.text}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : (
          <section aria-busy={writing || undefined} className={cx(sheet, "flex min-h-72 flex-1 flex-col bg-raised px-8 py-7 transition-shadow duration-300 focus-within:shadow-sheet")}>
            {v.subject !== null && (
              <label className="mb-4 flex items-baseline gap-3 border-b border-rule pb-3">
                <span className="text-sm font-semibold text-soft">Subject</span>
                <input className="min-w-0 flex-1 bg-transparent font-serif text-2xl font-medium tracking-[-0.01em] outline-none" value={v.subject} onChange={(e) => set({ ...v, subject: e.target.value }, "typed")} />
              </label>
            )}
            <div className="relative flex flex-1">
              {inking && !writing && (
                <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                  <InkText key={v.text} text={v.text} className={prose} />
                </div>
              )}
              {writing && <Writing lines={Math.min(9, Math.max(3, Math.ceil(v.text.length / 74)))} />}
              <textarea
                aria-label="Result"
                value={v.text}
                spellCheck
                readOnly={writing}
                onPointerDown={() => setInking(false)}
                onChange={(e) => (setInking(false), set({ ...v, text: e.target.value }, "typed"))}
                className={cx("min-h-56 w-full flex-1 resize-none bg-transparent outline-none", prose, writing ? "opacity-20 blur-[3px] transition-[opacity,filter] duration-500" : inking && "opacity-0")}
              />
            </div>
          </section>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <Button kind={actions ? "quiet" : "primary"} onClick={() => void attempt(() => api.copy(full)).then(() => say("Copied"))}>
            <Copy size={15} /> Copy
          </Button>
          <Button onClick={() => void saveAsDocument()}>
            <FileText size={15} /> Save as document
          </Button>
          <Button onClick={() => void exportText(v.subject || titleFrom(v.text), full)}>
            <Download size={15} /> Export
          </Button>
          {more}
        </div>
      </div>
      <div className="pb-4 md:-mx-3 md:min-h-0 md:overflow-y-auto md:px-3">
        <TransformPanel source={original} transcriptionId={transcriptionId} current={v.mode} onResult={accept} onBusy={setWriting} />
      </div>
    </div>
  );
}

/** Lines that write themselves while the AI works. */
export function Writing({ lines }: { lines: number }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 grid gap-[1.8rem] pt-4" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="writing-line" style={{ "--i": i, width: `${i === lines - 1 ? 46 : 100 - ((i * 37) % 17)}%` } as React.CSSProperties} />
      ))}
    </div>
  );
}

function Compare({ original, text, label, className }: { original: string; text: string; label: string; className: string }) {
  const parts = useMemo(() => compareWords(original, text), [original, text]);
  return (
    <div className="grid min-h-72 flex-1 gap-4 xl:grid-cols-2">
      <section className={cx(className, "rise p-7")}>
        <h3 className="mb-3 font-sans text-sm font-semibold tracking-normal text-soft">What you said</h3>
        <Side parts={parts.before} />
      </section>
      <section className={cx(className, "rise bg-raised p-7")} style={{ "--i": 2 } as React.CSSProperties}>
        <h3 className="mb-3 font-sans text-sm font-semibold tracking-normal text-soft">{label}</h3>
        <Side parts={parts.after} />
      </section>
    </div>
  );
}

const Side = ({ parts }: { parts: Piece[] }) => (
  <p className="whitespace-pre-wrap select-text">
    {parts.map((p, i) =>
      p.kind === "gone" ? (
        <del key={i} className="text-soft decoration-voice/70 decoration-1">
          {p.text}
        </del>
      ) : p.kind === "new" ? (
        <ins key={i} className="rounded-sm bg-marker/70 box-decoration-clone no-underline">
          {p.text}
        </ins>
      ) : (
        p.text
      ),
    )}
  </p>
);
