import { Button, Dialog, Empty, IconButton, Input, Notice, cx } from "@voiceflow/ui";
import { Copy, Download, Plus, Redo2, Trash2, Undo2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, toError, type Doc } from "../api";
import { SessionError } from "../components/ErrorNotice";
import { exportText } from "../components/exporting";
import { RecorderControls, RecorderLine } from "../components/Recorder";
import { TransformPanel } from "../components/TransformPanel";
import { useUndo } from "../components/useUndo";
import { joinSubject, plural, when, words } from "../format";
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
        <h1 className="text-3xl">Documents</h1>
        <Empty title="Write something longer" action={<Button kind="primary" onClick={() => void create()}><Plus size={16} /> New document</Button>}>
          Dictate a document piece by piece, edit it, and export it to Word, Markdown or plain text. Drafts save as you go.
        </Empty>
      </>
    );
  }
  return (
    <div className="grid min-h-0 flex-1 gap-6 md:grid-cols-[14rem_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl">Documents</h1>
          <IconButton label="New document" onClick={() => void create()}>
            <Plus size={19} />
          </IconButton>
        </div>
        <Input type="search" aria-label="Search documents" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
        <ul className="grid content-start gap-0.5 overflow-y-auto">
          {docs?.map((d) => (
            <li key={d.id}>
              <button type="button" aria-current={d.id === openDocument || undefined} onClick={() => select(d.id)} className={cx("w-full rounded-lg px-3 py-2 text-left transition", d.id === openDocument ? "bg-sheet shadow-sheet" : "hover:bg-accent-wash")}>
                <span className="block truncate font-semibold">{d.title || "Untitled"}</span>
                <span className="text-sm text-soft">{d.kind === "meeting" ? "Meeting, " : ""}{when(d.updated_at)}</span>
              </button>
            </li>
          ))}
          {docs?.length === 0 && <li className="px-3 py-2 text-soft">Nothing matches “{query}”.</li>}
        </ul>
      </div>
      {selected ? (
        <Editor key={selected.id} doc={selected} onChange={(d) => setDocs((l) => l?.map((x) => (x.id === d.id ? d : x)) ?? null)} onDeleted={() => (setDocs((l) => l?.filter((x) => x.id !== selected.id) ?? null), select(null))} />
      ) : (
        <Empty title="Choose a document">Or start a new one with the plus button.</Empty>
      )}
    </div>
  );
}

interface Draft {
  title: string;
  content: string;
}

function Editor({ doc, onChange, onDeleted }: { doc: Doc; onChange: (d: Doc) => void; onDeleted: () => void }) {
  const { session, owner, setOwner, say } = useApp();
  const { value: v, set, undo, redo, canUndo, canRedo } = useUndo<Draft>({ title: doc.title, content: doc.content });
  const [state, setState] = useState<"saved" | "saving" | { error: string }>("saved");
  const [removing, setRemoving] = useState(false);
  const [mode, setMode] = useState<string | null>(null);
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

  return (
    <div className="grid min-h-0 gap-6 xl:grid-cols-[minmax(0,1fr)_15.5rem]" onKeyDown={keys}>
      <div className="flex min-h-0 min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-soft" role="status">
            {typeof state === "object" ? <span className="text-voice">Not saved. {state.error}</span> : state === "saving" ? "Saving…" : "Saved on this computer"}
          </p>
          <div className="flex items-center">
            <IconButton label="Undo (Ctrl+Z)" disabled={!canUndo} onClick={undo}><Undo2 size={17} /></IconButton>
            <IconButton label="Redo (Ctrl+Y)" disabled={!canRedo} onClick={redo}><Redo2 size={17} /></IconButton>
            <IconButton label="Copy" disabled={!v.content} onClick={() => void attempt(() => api.copy(v.content)).then(() => say("Copied"))}><Copy size={17} /></IconButton>
            <IconButton label="Export" disabled={!v.content} onClick={() => void exportText(v.title, v.content)}><Download size={17} /></IconButton>
            <IconButton label="Delete" onClick={() => setRemoving(true)}><Trash2 size={17} /></IconButton>
          </div>
        </div>
        <section className="paper flex min-h-96 flex-1 flex-col rounded-2xl border border-rule px-9 py-8 shadow-sheet">
          <input aria-label="Title" className="mb-4 w-full bg-transparent font-serif text-3xl font-semibold outline-none" value={v.title} placeholder="Untitled" onChange={(e) => set({ ...v, title: e.target.value }, "typed")} />
          <textarea ref={area} aria-label="Document text" spellCheck className="w-full flex-1 resize-none bg-transparent font-serif text-[1.08rem] leading-[1.75] outline-none" value={v.content} placeholder="Place the cursor and dictate, or type." onChange={(e) => set({ ...v, content: e.target.value }, "typed")} />
          {mine && busy(mine) && <RecorderLine session={mine} className="mt-3 h-14" />}
        </section>
        {mine?.phase === "error" && <SessionError session={mine} />}
        {session && busy(session) && owner !== "document" && <Notice>Another recording is in progress.</Notice>}
        <div className="flex flex-wrap items-center gap-4 pb-1">
          <RecorderControls session={mine} onStart={start} disabled={busy(session) && owner !== "document"} idleLabel="Dictate here" />
          <span className="ml-auto text-sm text-soft tabular-nums">{plural(words(v.content), "word")}</span>
        </div>
      </div>
      <div className="min-h-0 overflow-y-auto pb-4 xl:border-l xl:border-rule xl:pl-5">
        <TransformPanel
          source={v.content}
          current={mode}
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
