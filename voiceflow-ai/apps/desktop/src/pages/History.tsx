import { Button, Dialog, Empty, IconButton, ModeGlyph, SearchField } from "@voiceflow/ui";
import { AnimatePresence, motion } from "framer-motion";
import { save } from "@tauri-apps/plugin-dialog";
import { ArrowLeft, Copy, Download, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type Transcription } from "../api";
import { PageHead } from "../App";
import { Sheet } from "../components/Sheet";
import { Workbench } from "../components/Workbench";
import { clock, languageLabel, plural, splitSubject, when } from "../format";
import { attempt, useApp, useBoot } from "../store";

const PAGE = 50;

export function History() {
  const { catalog, settings } = useBoot();
  const { dataVersion, say, go } = useApp();
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<Transcription[] | null>(null);
  const [more, setMore] = useState(false);
  const [open, setOpen] = useState<Transcription | null>(null);
  const [removing, setRemoving] = useState<Transcription | null>(null);
  const request = useRef(0);

  const load = useCallback(async (q: string, offset: number) => {
    const id = ++request.current;
    const page = await attempt(() => api.transcriptions(q, offset));
    if (!page || id !== request.current) return;
    setItems((old) => (offset ? [...(old ?? []), ...page] : page));
    setMore(page.length === PAGE);
  }, []);
  useEffect(() => {
    const t = setTimeout(() => void load(query, 0), query ? 200 : 0);
    return () => clearTimeout(t);
  }, [query, dataVersion, load]);

  if (open) {
    return (
      <Entry
        item={open}
        onBack={() => {
          setOpen(null);
          // Leaves time for the last edit to be stored.
          setTimeout(() => void load(query, 0), 150);
        }}
      />
    );
  }

  const exportAll = () =>
    attempt(async () => {
      const path = await save({ defaultPath: "voiceflow-history.csv", filters: [{ name: "Spreadsheet", extensions: ["csv"] }, { name: "JSON", extensions: ["json"] }] });
      if (path) say(`Exported ${plural(await api.exportHistory(path), "dictation")}`);
    });

  const byDay = new Map<string, Transcription[]>();
  for (const t of items ?? []) byDay.set(day(t.created_at), [...(byDay.get(day(t.created_at)) ?? []), t]);
  let place = 0;

  return (
    <>
      <PageHead
        title="History"
        action={
          <div className="flex items-center gap-2">
            <SearchField label="Search history" placeholder="Search what you said" value={query} onChange={setQuery} />
            <Button className="min-h-11" disabled={!items?.length} onClick={() => void exportAll()}>
              <Download size={15} /> Export all
            </Button>
          </div>
        }
      />
      {items && items.length === 0 ? (
        query ? (
          <Empty art={false} title="Nothing matches">No dictation contains “{query}”.</Empty>
        ) : (
          <Empty title={settings.save_history ? "Your dictations will be kept here" : "History is off"} action={settings.save_history ? <Button kind="primary" onClick={() => go("dictate")}>Go and say something</Button> : <Button onClick={() => go("settings", "privacy")}>Open Privacy</Button>}>
            {settings.save_history ? "They stay on this computer. You can search, edit and export them." : "New dictations are not saved. You can turn history on in Settings."}
          </Empty>
        )
      ) : (
        [...byDay].map(([name, list]) => (
          <section key={name} className="grid gap-x-8 border-t border-rule py-5 md:grid-cols-[10rem_minmax(0,1fr)]">
            <h2 className="pt-3 pb-2 text-2xl md:sticky md:top-20 md:self-start">{name}</h2>
            <ul>
              <AnimatePresence initial={false}>
                {list.map((t) => (
                  <motion.li key={t.id} exit={{ opacity: 0, height: 0, x: -40 }} transition={{ duration: 0.3 }} className="rise group flex items-center gap-1 rounded-2xl pr-3 transition-colors duration-200 hover:bg-sheet hover:shadow-sheet" style={{ "--i": place++ } as React.CSSProperties}>
                    <button type="button" className="flex min-w-0 flex-1 items-start gap-4 rounded-2xl px-3 py-3 text-left" onClick={() => setOpen(t)}>
                      <ModeGlyph mode={t.mode} size={32} className="shrink-0 transition-transform duration-300 ease-out group-hover:-rotate-6" />
                      <span className="grid min-w-0 gap-0.5">
                        <span className="line-clamp-2 font-serif text-[1.18rem] leading-snug">{preview(t.final_text)}</span>
                        <span className="text-sm text-soft">
                          {timeOf(t.created_at)}, {clock(t.duration_ms)} long, {plural(t.word_count, "word")}
                          {t.language && t.language !== "en" && `, ${languageLabel(catalog, t.language)}`}
                          {t.target_app && `, for ${t.target_app}`}
                        </span>
                      </span>
                    </button>
                    <span className="flex opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100">
                      <IconButton label="Copy" onClick={() => void attempt(() => api.copy(t.final_text)).then(() => say("Copied"))}>
                        <Copy size={17} />
                      </IconButton>
                      <IconButton label="Delete" onClick={() => setRemoving(t)}>
                        <Trash2 size={17} />
                      </IconButton>
                    </span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </section>
        ))
      )}
      {more && (
        <Button className="mt-4 self-center" onClick={() => void load(query, items?.length ?? 0)}>
          Show older
        </Button>
      )}
      <Dialog
        open={!!removing}
        title="Delete this dictation?"
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button onClick={() => setRemoving(null)}>Keep it</Button>
            <Button
              kind="danger"
              onClick={() =>
                void attempt(async () => {
                  await api.deleteTranscription(removing!.id);
                  setItems((l) => l?.filter((x) => x.id !== removing!.id) ?? null);
                  setRemoving(null);
                  say("Deleted");
                })
              }
            >
              Delete
            </Button>
          </>
        }
      >
        <p>The text{removing?.has_audio ? " and its recording are" : " is"} removed from this computer. You can’t undo this.</p>
      </Dialog>
    </>
  );
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const day = (iso: string) => when(iso).split(",")[0]!;
/** The text on one line, without Markdown marks. Lines without a full stop get a comma, so lists stay readable. */
function preview(text: string): string {
  const { subject, body } = splitSubject(text);
  const lines = body.split("\n").flatMap((l) => l.replace(/^\s*(#+|[-*])\s*(\[.\]\s*)?/, "").trim() || []);
  const line = lines.map((l, i) => (i === lines.length - 1 || /[.,:;!?।]$/.test(l) ? l : `${l},`)).join(" ");
  return subject ? `${subject}. ${line}` : line;
}

function Entry({ item, onBack }: { item: Transcription; onBack: () => void }) {
  const { catalog } = useBoot();
  const initial = useMemo(() => {
    const { subject, body } = splitSubject(item.final_text);
    return { text: body, subject, mode: item.mode, unsupported: [] };
  }, [item]);
  return (
    <Sheet>
      <Workbench
        original={item.raw_text}
        initial={initial}
        transcriptionId={item.id}
        segments={item.segments}
        header={
          <div className="flex items-center gap-3">
            <IconButton label="Back to history" onClick={onBack} className="-ml-2 !size-11 bg-ink/[0.06]">
              <ArrowLeft size={19} />
            </IconButton>
            <div>
              <h1 className="text-2xl">{when(item.created_at)}</h1>
              <p className="text-sm text-soft">
                {languageLabel(catalog, item.language)}, {clock(item.duration_ms)}, transcribed by {item.provider}
                {item.model && ` (${item.model})`}
              </p>
            </div>
          </div>
        }
      />
    </Sheet>
  );
}
