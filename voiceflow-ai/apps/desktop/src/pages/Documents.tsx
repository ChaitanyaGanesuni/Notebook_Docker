import { Button, Dialog, Empty, IconButton, Notice, SearchField, cx } from "@voiceflow/ui";
import { AnimatePresence } from "framer-motion";
import { ArrowLeft, Copy, Download, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageHead } from "../App";
import { api, toError, type Doc } from "../api";
import { SessionError } from "../components/ErrorNotice";
import { exportText } from "../components/exporting";
import { PageCard } from "../components/PageCard";
import { RecorderControls } from "../components/Recorder";
import { Sheet } from "../components/Sheet";
import { TransformPanel } from "../components/TransformPanel";
import { useUndo } from "../components/useUndo";
import { Writing } from "../components/Workbench";
import { joinSubject, plural, words } from "../format";
import { attempt, busy, useApp } from "../store";

export function Documents() {
  const { openDocument, dataVersion } = useApp();
  const [docs, setDocs] = useState<Doc[] | null>(null);
  const [query, setQuery] = useState("");
  const selected = docs?.find((d) => d.id === openDocument) ?? null;

  const load = useCallback(async () => {
    const list = await attempt(() => api.documents(query));
    if (list) setDocs(list);
  }, [query]);
  useEffect(() => {
    const t = setTimeout(() => void load(), query ? 200 : 0);
    return () => clearTimeout(t);
  }, [load, query, dataVersion]);

  const select = (id: string | null) => useApp.setState({ openDocument: id });
  const create = () =>
    attempt(async () => {
      const d = await api.saveDocument({ id: null, title: "Untitled", content: "", kind: "document" });
      setQuery("");
      setDocs((l) => [d, ...(l ?? [])]);
      select(d.id);
    });

  if (docs && docs.length === 0 && !query) {
    return (
      <>
        <PageHead title="Documents" />
        <Empty title="Write something longer" action={<Button kind="primary" onClick={() => void create()}><Plus size={16} /> New document</Button>}>
          Dictate a document piece by piece, edit it, and export it to Word, Markdown or plain text. Drafts save as you go.
        </Empty>
      </>
    );
  }
  return (
    <>
      <PageHead title="Documents" action={<SearchField label="Search documents" placeholder="Search" value={query} onChange={setQuery} />} />
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(11.5rem,1fr))] gap-x-7 gap-y-9">
        <li className="rise">
          <button type="button" onClick={() => void create()} className="group grid w-full gap-3 rounded-2xl text-left">
            <span className="grid aspect-[4/5] place-items-center rounded-xl border-2 border-dashed border-control/50 transition duration-300 ease-out group-hover:-translate-y-2 group-hover:border-accent group-hover:bg-sheet">
              <span className="sun size-16 transition-transform duration-500 ease-out group-hover:rotate-90">
                <Plus size={26} />
              </span>
            </span>
            <span className="px-1 font-serif text-lg font-medium">New document</span>
          </button>
        </li>
        {docs?.map((d, i) => <PageCard key={d.id} doc={d} index={i + 1} onOpen={() => select(d.id)} />)}
      </ul>
      {docs?.length === 0 && <p className="pt-6 text-soft">Nothing matches “{query}”.</p>}
      <AnimatePresence>
        {selected && (
          <Sheet key={selected.id}>
            <Editor doc={selected} onBack={() => select(null)} onChange={(d) => setDocs((l) => l?.map((x) => (x.id === d.id ? d : x)) ?? null)} onDeleted={() => (setDocs((l) => l?.filter((x) => x.id !== selected.id) ?? null), select(null))} />
          </Sheet>
        )}
      </AnimatePresence>
    </>
  );
}

interface Draft {
  title: string;
  content: string;
}

function Editor({ doc, onBack, onChange, onDeleted }: { doc: Doc; onBack: () => void; onChange: (d: Doc) => void; onDeleted: () => void }) {
  const { session, owner, setOwner, say } = useApp();
  const { value: v, set, undo, redo, canUndo, canRedo } = useUndo<Draft>({ title: doc.title, content: doc.content });
  const [state, setState] = useState<"saved" | "saving" | { error: string }>("saved");
  const [removing, setRemoving] = useState(false);
  const [mode, setMode] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const caret = useRef<number | null>(null);
  const stored = useRef(v);
  const latest = useRef(v);
  latest.current = v;

  const store = useCallback(async () => {
    const now = latest.current;
    if (now === stored.current) return;
    try {
      const d = await api.saveDocument({ id: doc.id, title: now.title, content: now.content, kind: doc.kind });
      stored.current = now;
      setState(latest.current === now ? "saved" : "saving");
      onChange(d);
    } catch (e) {
      setState({ error: toError(e).message });
    }
  }, [doc.id, doc.kind]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (v === stored.current) return;
    setState("saving");
    const t = setTimeout(() => void store(), 700);
    return () => clearTimeout(t);
  }, [v, store]);
  useEffect(() => () => void store(), [store]);

  // A finished take goes in where the caret was when it started.
  const taken = useRef(0);
  useEffect(() => {
    if (owner !== "document" || session?.phase !== "completed" || !session.outcome || taken.current === session.take) return;
    taken.current = session.take;
    const o = session.outcome;
    const said = joinSubject(o.subject, o.text);
    const at = Math.min(caret.current ?? latest.current.content.length, latest.current.content.length);
    const [before, after] = [latest.current.content.slice(0, at), latest.current.content.slice(at)];
    const lead = before && !/\s$/.test(before) ? (/[.!?।:]$/.test(before) || said.includes("\n") ? "\n\n" : " ") : "";
    const tail = after && !/^\s/.test(after) ? " " : "";
    set({ ...latest.current, content: before + lead + said + tail + after });
    const end = (before + lead + said).length;
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(end, end);
    });
    if (o.transform_error) say(`Added as you said it. ${o.transform_error.message}`, "error");
    void attempt(api.cancel);
  }, [owner, session, set, say]);

  const mine = owner === "document" ? session : null;
  const start = () => {
    caret.current = area.current?.selectionStart ?? v.content.length;
    setOwner("document");
    void attempt(() => api.start());
  };
  const keys = (e: React.KeyboardEvent) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    const k = e.key.toLowerCase();
    if (k === "z" && !e.shiftKey) (e.preventDefault(), undo());
    else if (k === "y" || (k === "z" && e.shiftKey)) (e.preventDefault(), redo());
  };

  const away = busy(session) && owner !== "document";
  return (
    <div className="grid flex-1 gap-x-7 gap-y-6 md:min-h-0 md:grid-cols-[minmax(0,1fr)_15.5rem] lg:gap-x-10 lg:grid-cols-[minmax(0,1fr)_19.5rem]" onKeyDown={keys}>
      <div className="flex min-h-0 min-w-0 flex-col">
        <div className="flex items-center gap-3">
          <IconButton label="All documents" onClick={onBack} className="-ml-2 !size-11 bg-ink/[0.06]"><ArrowLeft size={19} /></IconButton>
          <p className="flex-1 text-sm text-soft" role="status">
            {typeof state === "object" ? <span className="text-voice">Not saved. {state.error}</span> : state === "saving" ? "Saving…" : "Saved on this computer"}
          </p>
          <span className="text-sm text-soft tabular-nums">{plural(words(v.content), "word")}</span>
          <div className="flex items-center">
            <IconButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}><Undo2 size={18} /></IconButton>
            <IconButton label="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}><Redo2 size={18} /></IconButton>
            <IconButton label="Copy" disabled={!v.content} onClick={() => void attempt(() => api.copy(v.content)).then(() => say("Copied"))}><Copy size={18} /></IconButton>
            <IconButton label="Export" disabled={!v.content} onClick={() => void exportText(v.title, v.content)}><Download size={18} /></IconButton>
            <IconButton label="Delete" onClick={() => setRemoving(true)}><Trash2 size={18} /></IconButton>
          </div>
        </div>
        <div className="mx-auto flex w-full max-w-[44rem] flex-1 flex-col pt-7">
          <textarea
            aria-label="Title"
            rows={1}
            className="mb-5 w-full shrink-0 resize-none [field-sizing:content] bg-transparent font-serif text-4xl leading-tight font-medium tracking-[-0.025em] outline-none lg:text-[2.7rem]"
            value={v.title}
            placeholder="Untitled"
            onChange={(e) => set({ ...v, title: e.target.value.replace(/\n+/g, " ") }, "typed")}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              area.current?.focus();
            }}
          />
          <div className="relative flex min-h-64 flex-1">
            {writing && <Writing lines={Math.min(9, Math.max(3, Math.ceil(v.content.length / 74)))} />}
            <textarea ref={area} aria-label="Document text" spellCheck readOnly={writing} className={cx("w-full flex-1 resize-none bg-transparent font-serif text-[1.25rem] leading-[1.7] outline-none transition-[opacity,filter] duration-500", writing && "opacity-20 blur-[3px]")} value={v.content} placeholder="Place the cursor and dictate, or type." onChange={(e) => set({ ...v, content: e.target.value }, "typed")} />
          </div>
          <div className="grid justify-items-center gap-3 pt-3 pb-1">
            {mine?.phase === "error" && <SessionError session={mine} />}
            {away && <Notice>Another recording is in progress.</Notice>}
            <RecorderControls session={mine} onStart={start} disabled={away} idleLabel="Dictate here" />
          </div>
        </div>
      </div>
      <div className="pb-4 md:-mx-3 md:min-h-0 md:overflow-y-auto md:px-3">
        <TransformPanel
          source={v.content}
          current={mode}
          onBusy={setWriting}
          onResult={(out, m) => {
            set({ ...v, content: joinSubject(out.subject, out.text) });
            setMode(m);
            if (out.unsupported.length) say(`Check ${out.unsupported.join(", ")}: not in your text before.`);
            else say("Rewritten. Ctrl+Z brings the old text back.");
          }}
        />
      </div>
      <Dialog open={removing} title={`Delete “${v.title || "Untitled"}”?`} onClose={() => setRemoving(false)}
        footer={<><Button onClick={() => setRemoving(false)}>Keep it</Button><Button kind="danger" onClick={() => void attempt(async () => { await api.deleteDocument(doc.id); stored.current = latest.current; onDeleted(); say("Deleted"); })}>Delete</Button></>}>
        <p>You can’t undo this.</p>
      </Dialog>
    </div>
  );
}
