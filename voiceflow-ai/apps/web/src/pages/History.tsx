import { Button, Dialog, Empty, IconButton, ModeGlyph, PageHead, SearchField, Segmented, Sheet, byDay, clock, plural, preview, timeOf, when } from "@voiceflow/ui";
import { AnimatePresence } from "framer-motion";
import { ArrowLeft, Copy, Trash2 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { LoadError } from "../App";
import { api, type Transcript } from "../api";
import { languageLabel, modeLabel } from "../catalog";
import { copy } from "../share";
import { attempt, useApp, useLoad } from "../store";

const PAGE = 50;

export function History() {
  const say = useApp((s) => s.say);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<Transcript | null>(null);
  const [end, setEnd] = useState(false);
  const { data: items, error, reload, change } = useLoad(async () => {
    const page = await api.transcripts(query, "");
    setEnd(page.length < PAGE);
    return page;
  }, [query], query ? 200 : 0);
  const older = () =>
    attempt(async () => {
      const page = await api.transcripts(query, items!.at(-1)!.created_at);
      change((l) => [...l, ...page.filter((t) => !l.some((x) => x.id === t.id))]);
      setEnd(page.length < PAGE);
    });
  let place = 0;

  return (
    <>
      <PageHead title="History" action={(!!items?.length || query) && <SearchField label="Search history" placeholder="Search what you said" value={query} onChange={setQuery} />} />
      {error && <LoadError error={error} retry={() => void reload()} />}
      {items?.length === 0 &&
        (query ? (
          <p className="text-soft">No dictation contains “{query}”.</p>
        ) : (
          <Empty title="Your dictations stay on your computer">To see them here too, open Settings, then Account, in the desktop app and turn on syncing transcripts. Audio is never synced.</Empty>
        ))}
      {byDay(items ?? []).map(([day, list]) => (
        <section key={day} className="grid gap-x-8 border-t border-rule py-5 md:grid-cols-[10rem_minmax(0,1fr)]">
          <h2 className="pt-3 pb-2 text-2xl md:sticky md:top-20 md:self-start">{day}</h2>
          <ul>
            {list.map((t) => (
              <li key={t.id} className="rise group rounded-2xl transition-colors duration-200 hover:bg-sheet hover:shadow-sheet" style={{ "--i": Math.min(place++, 12) } as CSSProperties}>
                <button type="button" className="flex w-full min-w-0 items-start gap-4 rounded-2xl px-3 py-3 text-left" onClick={() => setOpen(t)}>
                  <ModeGlyph mode={t.mode} size={32} className="shrink-0 transition-transform duration-300 ease-out group-hover:-rotate-6" />
                  <span className="grid min-w-0 gap-0.5">
                    <span className="line-clamp-2 font-serif text-[1.18rem] leading-snug">{preview(t.final_text)}</span>
                    <span className="text-sm text-soft">
                      {timeOf(t.created_at)}, {plural(t.word_count, "word")}
                      {t.language && t.language !== "en" && `, ${languageLabel(t.language)}`}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!!items?.length && !end && (
        <Button className="mt-4 self-center" onClick={() => void older()}>
          Show older
        </Button>
      )}
      <AnimatePresence>
        {open && (
          <Sheet key={open.id} className="z-30">
            <Entry
              t={open}
              onBack={() => setOpen(null)}
              onDeleted={() => {
                change((l) => l.filter((x) => x.id !== open.id));
                setOpen(null);
                say("Deleted");
              }}
            />
          </Sheet>
        )}
      </AnimatePresence>
    </>
  );
}

function Entry({ t, onBack, onDeleted }: { t: Transcript; onBack: () => void; onDeleted: () => void }) {
  const say = useApp((s) => s.say);
  const [view, setView] = useState<"final" | "raw">("final");
  const [removing, setRemoving] = useState(false);
  const text = view === "raw" ? t.raw_text : t.final_text;
  const facts = [t.language && languageLabel(t.language), t.duration_ms > 0 && clock(t.duration_ms), t.target_app && `for ${t.target_app}`, t.provider && `transcribed by ${t.provider}`].filter(Boolean);
  return (
    <article className="mx-auto flex w-full max-w-[46rem] flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <IconButton label="Back to history" onClick={onBack} className="-ml-2 !size-11 bg-ink/[0.06]">
          <ArrowLeft size={19} />
        </IconButton>
        <div className="flex-1">
          <h1 className="text-2xl">{when(t.created_at)}</h1>
          <p className="text-sm text-soft">{facts.join(", ")}</p>
        </div>
        <IconButton label="Copy" onClick={() => void attempt(() => copy(text)).then(() => say("Copied"))}>
          <Copy size={18} />
        </IconButton>
        <IconButton label="Delete" onClick={() => setRemoving(true)}>
          <Trash2 size={18} />
        </IconButton>
      </div>
      {t.raw_text !== t.final_text && (
        <div>
          <Segmented label="Version" value={view} onChange={setView} options={[{ id: "final", label: modeLabel(t.mode) }, { id: "raw", label: "As spoken" }]} />
        </div>
      )}
      <p className="font-serif text-[1.25rem] leading-[1.7] whitespace-pre-wrap">{text}</p>
      <Dialog
        open={removing}
        title="Delete this dictation?"
        onClose={() => setRemoving(false)}
        footer={
          <>
            <Button onClick={() => setRemoving(false)}>Keep it</Button>
            <Button kind="danger" onClick={() => void attempt(async () => (await api.deleteTranscript(t.id), onDeleted()))}>
              Delete
            </Button>
          </>
        }
      >
        <p>It is also deleted on every computer that syncs transcripts with this account. You can’t undo this.</p>
      </Dialog>
    </article>
  );
}
