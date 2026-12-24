import { Button, IconButton, Notice, Segmented, cx } from "@voiceflow/ui";
import { motion } from "framer-motion";
import { Copy, Download, FileText, Redo2, Undo2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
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
}: {
  original: string;
  initial: Version;
  transcriptionId: string | null;
  segments?: Segment[];
  documentKind?: string;
  header?: ReactNode;
  actions?: ReactNode;
}) {
  const { catalog } = useBoot();
  const say = useApp((s) => s.say);
  const go = useApp((s) => s.go);
  const { value: v, set, undo, redo, canUndo, canRedo } = useUndo<Version>(initial);
  const [view, setView] = useState<View>("result");
  const [saveError, setSaveError] = useState<string | null>(null);
  const stored = useRef(initial);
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
    set({ text: out.text, subject: out.subject, mode, unsupported: out.unsupported });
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

  return (
    <div className="grid min-h-0 flex-1 gap-6 lg:grid-cols-[minmax(0,1fr)_15.5rem]">
      <div className="flex min-h-0 min-w-0 flex-col gap-3" onKeyDown={keys}>
        {header}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Segmented label="View" value={view} options={views} onChange={setView} />
          <div className="flex items-center">
            <IconButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}>
              <Undo2 size={17} />
            </IconButton>
            <IconButton label="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}>
              <Redo2 size={17} />
            </IconButton>
          </div>
        </div>
        {v.unsupported.length > 0 && (
          <Notice tone="check">
            Check {v.unsupported.map((u) => `“${u}”`).join(", ")}. {v.unsupported.length === 1 ? "It appears" : "They appear"} in the result, but you didn’t say {v.unsupported.length === 1 ? "it" : "them"}.
          </Notice>
        )}
        {saveError && <Notice tone="error">Your last edit is not saved. {saveError}</Notice>}
        <div className={cx("min-h-72 flex-1", view === "compare" && "grid gap-4 xl:grid-cols-2")}>
          {view === "compare" && (
            <section className="paper flex flex-col rounded-2xl border border-rule p-6">
              <h3 className="mb-3 font-sans text-sm font-semibold text-soft">What you said</h3>
              <p className="font-serif text-[1.05rem] leading-relaxed whitespace-pre-wrap select-text">{original}</p>
            </section>
          )}
          {view === "timeline" ? (
            <section className="paper h-full overflow-y-auto rounded-2xl border border-rule p-6 shadow-sheet">
              <ol className="grid gap-3">
                {segments.map((s) => (
                  <li key={s.start_ms} className="grid grid-cols-[3.5rem_1fr] gap-3 font-serif text-[1.05rem] leading-relaxed">
                    <time className="pt-0.5 font-sans text-sm text-soft tabular-nums">{clock(s.start_ms)}</time>
                    <span className="select-text">{s.text}</span>
                  </li>
                ))}
              </ol>
            </section>
          ) : (
            <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="paper flex h-full min-h-72 flex-col rounded-2xl border border-rule p-6 shadow-sheet focus-within:border-control">
              {view === "compare" && <h3 className="mb-3 font-sans text-sm font-semibold text-soft">{modeLabel(catalog, v.mode)}</h3>}
              {v.subject !== null && (
                <label className="mb-3 flex items-baseline gap-2 border-b border-rule pb-2">
                  <span className="text-sm font-semibold text-soft">Subject</span>
                  <input className="min-w-0 flex-1 bg-transparent font-serif text-lg font-semibold outline-none" value={v.subject} onChange={(e) => set({ ...v, subject: e.target.value }, "typed")} />
                </label>
              )}
              <textarea
                aria-label="Result"
                value={v.text}
                spellCheck
                onChange={(e) => set({ ...v, text: e.target.value }, "typed")}
                className="min-h-56 w-full flex-1 resize-none bg-transparent font-serif text-[1.05rem] leading-relaxed outline-none"
              />
            </motion.section>
          )}
        </div>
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
          <span className="ml-auto text-sm text-soft tabular-nums">{plural(words(v.text), "word")}</span>
        </div>
      </div>
      <div className="min-h-0 overflow-y-auto pb-4 lg:border-l lg:border-rule lg:pl-5">
        <TransformPanel source={original} transcriptionId={transcriptionId} current={v.mode} onResult={accept} />
      </div>
    </div>
  );
}
