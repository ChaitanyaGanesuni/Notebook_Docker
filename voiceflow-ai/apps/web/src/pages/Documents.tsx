import { Button, Dialog, Empty, IconButton, PageCard, PageHead, SearchField, Sheet, plural, words } from "@voiceflow/ui";
import { AnimatePresence } from "framer-motion";
import { ArrowLeft, Copy, Download, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { LoadError } from "../App";
import { api, type Doc } from "../api";
import { copy, download } from "../share";
import { attempt, useApp, useLoad } from "../store";

export function Documents() {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const { data: docs, error, reload, change } = useLoad(() => api.documents(query), [query], query ? 200 : 0);
  const selected = docs?.find((d) => d.id === open);
  const create = () =>
    attempt(async () => {
      const d = await api.createDocument({ title: "Untitled", content: "" });
      change((l) => [d, ...l]);
      setOpen(d.id);
    });

  return (
    <>
      <PageHead
        title="Documents"
        action={
          <div className="flex flex-wrap items-center gap-2">
            {(!!docs?.length || query) && <SearchField label="Search documents" placeholder="Search" value={query} onChange={setQuery} />}
            <Button kind="primary" className="min-h-11" onClick={() => void create()}>
              <Plus size={16} /> New document
            </Button>
          </div>
        }
      />
      {error && <LoadError error={error} retry={() => void reload()} />}
      {docs?.length === 0 && (query ? <p className="text-soft">Nothing matches “{query}”.</p> : <Empty title="Your documents will be here">Write one now, or turn on sync in the desktop app: open Settings, then Account, and sign in with this account.</Empty>)}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-7 gap-y-9">
        {docs?.map((d, i) => <PageCard key={d.id} doc={d} index={i} onOpen={() => setOpen(d.id)} />)}
      </ul>
      <AnimatePresence>
        {selected && (
          <Sheet key={selected.id} className="z-30">
            <Editor
              doc={selected}
              onBack={() => setOpen(null)}
              onChange={(d) => change((l) => l.map((x) => (x.id === d.id ? d : x)))}
              onDeleted={() => {
                setOpen(null);
                change((l) => l.filter((x) => x.id !== selected.id));
              }}
            />
          </Sheet>
        )}
      </AnimatePresence>
    </>
  );
}

function Editor({ doc, onBack, onChange, onDeleted }: { doc: Doc; onBack: () => void; onChange: (d: Doc) => void; onDeleted: () => void }) {
  const say = useApp((s) => s.say);
  const [v, setV] = useState({ title: doc.title, content: doc.content });
  const [state, setState] = useState<"saved" | "saving" | { error: string }>("saved");
  const [removing, setRemoving] = useState(false);
  const stored = useRef(v);
  const latest = useRef(v);
  latest.current = v;

  const store = useCallback(async () => {
    const now = latest.current;
    if (now === stored.current) return;
    try {
      const d = await api.saveDocument(doc.id, now);
      stored.current = now;
      setState(latest.current === now ? "saved" : "saving");
      onChange(d);
    } catch (e) {
      setState({ error: (e as Error).message });
    }
  }, [doc.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (v === stored.current) return;
    setState("saving");
    const t = setTimeout(() => void store(), 900);
    return () => clearTimeout(t);
  }, [v, store]);
  useEffect(() => () => void store(), [store]);
  // Closing the tab must not lose the last words.
  useEffect(() => {
    const ask = (e: BeforeUnloadEvent) => latest.current !== stored.current && e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-[46rem] flex-1 flex-col">
      <div className="flex items-center gap-2">
        <IconButton label="All documents" onClick={onBack} className="-ml-2 !size-11 bg-ink/[0.06]">
          <ArrowLeft size={19} />
        </IconButton>
        <p className="flex flex-1 items-center gap-2 text-sm text-soft" role="status">
          {typeof state === "object" ? (
            <>
              <span className="text-voice">Not saved. {state.error}</span>
              <Button onClick={() => void store()}>Try again</Button>
            </>
          ) : state === "saving" ? (
            "Saving…"
          ) : (
            "Saved"
          )}
        </p>
        <span className="text-sm text-soft tabular-nums max-sm:hidden">{plural(words(v.content), "word")}</span>
        <IconButton label="Copy" disabled={!v.content} onClick={() => void attempt(() => copy(v.content)).then(() => say("Copied"))}>
          <Copy size={18} />
        </IconButton>
        <IconButton label="Download as Markdown" disabled={!v.content} onClick={() => download(v.title, `# ${v.title}\n\n${v.content}\n`)}>
          <Download size={18} />
        </IconButton>
        <IconButton label="Delete" onClick={() => setRemoving(true)}>
          <Trash2 size={18} />
        </IconButton>
      </div>
      <textarea aria-label="Title" rows={1} maxLength={500} placeholder="Untitled" className="mt-7 mb-5 w-full shrink-0 resize-none [field-sizing:content] bg-transparent font-serif text-4xl leading-tight font-medium tracking-[-0.025em] outline-none" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value.replace(/\n+/g, " ") })} />
      <textarea aria-label="Document text" placeholder="Write here." className="min-h-64 w-full flex-1 resize-none bg-transparent font-serif text-[1.25rem] leading-[1.7] outline-none" value={v.content} onChange={(e) => setV({ ...v, content: e.target.value })} />
      <Dialog
        open={removing}
        title={`Delete “${v.title || "Untitled"}”?`}
        onClose={() => setRemoving(false)}
        footer={
          <>
            <Button onClick={() => setRemoving(false)}>Keep it</Button>
            <Button
              kind="danger"
              onClick={() =>
                void attempt(async () => {
                  await api.deleteDocument(doc.id);
                  stored.current = latest.current;
                  onDeleted();
                  say("Deleted");
                })
              }
            >
              Delete
            </Button>
          </>
        }
      >
        <p>It is also deleted on every computer that syncs with this account. You can’t undo this.</p>
      </Dialog>
    </div>
  );
}
