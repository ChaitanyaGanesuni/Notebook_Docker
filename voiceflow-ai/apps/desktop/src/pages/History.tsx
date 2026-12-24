import { Button, Dialog, Empty, IconButton, Input } from "@voiceflow/ui";
import { save } from "@tauri-apps/plugin-dialog";
import { ArrowLeft, Download, Trash2 } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, type Transcription } from "../api";
import { Workbench } from "../components/Workbench";
import { clock, languageLabel, modeLabel, plural, splitSubject, when } from "../format";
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

  return (
    <div className="grid max-w-5xl gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">History</h1>
        <div className="flex items-center gap-2">
          <Input type="search" aria-label="Search history" placeholder="Search what you said" className="!w-64" value={query} onChange={(e) => setQuery(e.target.value)} />
          <Button disabled={!items?.length} onClick={() => void exportAll()}>
            <Download size={15} /> Export all
          </Button>
        </div>
      </header>
      {items && items.length === 0 ? (
        query ? (
          <Empty title="Nothing matches">No dictation contains “{query}”.</Empty>
        ) : (
          <Empty title={settings.save_history ? "Your dictations will be kept here" : "History is off"} action={settings.save_history ? <Button kind="primary" onClick={() => go("dictate")}>Start dictating</Button> : <Button onClick={() => go("settings", "privacy")}>Open Privacy</Button>}>
            {settings.save_history ? "They stay on this computer. You can search, edit and export them." : "New dictations are not saved. You can turn history on in Settings."}
          </Empty>
        )
      ) : (
        <ul className="paper divide-y divide-rule rounded-2xl border border-rule">
          {items?.map((t) => (
            <li key={t.id} className="group flex items-start gap-2 pr-3 hover:bg-accent-wash/50">
              <button type="button" className="grid min-w-0 flex-1 gap-1 px-5 py-4 text-left" onClick={() => setOpen(t)}>
                <span className="line-clamp-2 font-serif text-[1.05rem]">{t.final_text}</span>
                <span className="text-sm text-soft">
                  {when(t.created_at)}. {modeLabel(catalog, t.mode)}, {clock(t.duration_ms)}, {plural(t.word_count, "word")}
                  {t.language && `, ${languageLabel(catalog, t.language)}`}
                  {t.target_app && `, for ${t.target_app}`}
                </span>
              </button>
              <IconButton label="Delete" className="mt-3.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100" onClick={() => setRemoving(t)}>
                <Trash2 size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
      {more && (
        <Button className="justify-self-center" onClick={() => void load(query, items?.length ?? 0)}>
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
    </div>
  );
}

function Entry({ item, onBack }: { item: Transcription; onBack: () => void }) {
  const { catalog } = useBoot();
  const initial = useMemo(() => {
    const { subject, body } = splitSubject(item.final_text);
    return { text: body, subject, mode: item.mode, unsupported: [] };
  }, [item]);
  return (
    <Workbench
      original={item.raw_text}
      initial={initial}
      transcriptionId={item.id}
      segments={item.segments}
      header={
        <div className="flex items-center gap-3">
          <IconButton label="Back to history" onClick={onBack}>
            <ArrowLeft size={18} />
          </IconButton>
          <div>
            <h1 className="text-xl">{when(item.created_at)}</h1>
            <p className="text-sm text-soft">
              {languageLabel(catalog, item.language)}, {clock(item.duration_ms)}, transcribed by {item.provider}
              {item.model && ` (${item.model})`}
            </p>
          </div>
        </div>
      }
    />
  );
}
