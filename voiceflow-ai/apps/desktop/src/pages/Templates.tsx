import { Button, Dialog, Empty, Field, IconButton, Input, ModeGlyph, Select, TextArea, cx } from "@voiceflow/ui";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { PageHead } from "../App";
import { api, toError, type Template } from "../api";
import { modeLabel } from "../format";
import { attempt, useApp, useBoot } from "../store";

type Draft = Omit<Template, "id"> & { id: string | null };
const BLANK: Draft = { id: null, name: "", mode: "professional", instructions: "" };

export function Templates() {
  const { catalog, settings, has_ai } = useBoot();
  const { say, patch, dataVersion, go } = useApp();
  const [items, setItems] = useState<Template[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<Template | null>(null);

  const load = useCallback(async () => {
    const l = await attempt(api.templates);
    if (l) setItems(l);
  }, []);
  useEffect(() => void load(), [load, dataVersion]);

  const edit = (d: Draft | null) => {
    setDraft(d);
    setError(null);
  };
  const save = async () => {
    try {
      await api.saveTemplate(draft!);
      edit(null);
      say("Template saved");
      await load();
    } catch (e) {
      setError(toError(e).message);
    }
  };

  return (
    <>
      <PageHead
        title="Templates"
        action={
          <Button kind="primary" className="min-h-11 !px-5" onClick={() => edit(BLANK)}>
            <Plus size={16} /> New template
          </Button>
        }
      >
        Instructions you use often. Pick one before you dictate, or apply it to text you already have.
      </PageHead>
      {items?.length === 0 && <Empty title="No templates yet">Create one for text you write again and again, such as a status update or a support reply.</Empty>}
      <ul className="grid gap-5 md:grid-cols-2">
        {items?.map((t, i) => {
          const chosen = settings.template_id === t.id;
          return (
            <motion.li
              key={t.id}
              className={cx("rise paper group flex flex-col rounded-3xl border p-6 transition-[border-color,box-shadow] duration-300 hover:shadow-lift", chosen ? "border-accent shadow-sheet" : "border-rule")}
              style={{ "--i": i } as React.CSSProperties}
            >
              <div className="flex items-start gap-5">
                <span className="relative shrink-0">
                  <ModeGlyph mode={t.mode} size={58} className="drop-shadow-md transition-transform duration-500 ease-out group-hover:-translate-y-1 group-hover:-rotate-6" />
                  <AnimatePresence>{chosen && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} className="sun !absolute -right-3 -bottom-2 size-8"><Check size={17} strokeWidth={2.6} /></motion.span>}</AnimatePresence>
                </span>
                <div className="min-w-0 flex-1">
                  <h2 className="text-2xl">{t.name}</h2>
                  <p className="text-sm text-soft">Starts from {modeLabel(catalog, t.mode).toLowerCase()}</p>
                </div>
              </div>
              <p className="mt-4 line-clamp-4 flex-1 font-serif text-[1.08rem] leading-relaxed whitespace-pre-line">{t.instructions}</p>
              <div className="mt-5 flex items-center gap-1">
                <Button
                  kind={chosen ? "primary" : "quiet"}
                  aria-pressed={chosen}
                  disabled={!has_ai}
                  title={has_ai ? undefined : "Templates need an AI provider"}
                  onClick={() => void patch({ template_id: chosen ? null : t.id }).then((ok) => ok && say(chosen ? "Dictation is back to your usual form" : `Dictation now uses “${t.name}”`))}
                >
                  {chosen ? "In use" : "Use for dictation"}
                </Button>
                <span className="ml-auto flex">
                  <IconButton label={`Edit ${t.name}`} onClick={() => edit(t)}>
                    <Pencil size={17} />
                  </IconButton>
                  <IconButton label={`Delete ${t.name}`} onClick={() => setRemoving(t)}>
                    <Trash2 size={17} />
                  </IconButton>
                </span>
              </div>
            </motion.li>
          );
        })}
      </ul>
      {!has_ai && !!items?.length && (
        <p className="pt-5 text-sm text-soft">
          Templates need an AI provider.{" "}
          <button type="button" className="font-semibold text-ink underline underline-offset-4" onClick={() => go("settings", "providers")}>
            Connect one
          </button>
        </p>
      )}
      <Dialog
        open={!!draft}
        title={draft?.id ? "Edit template" : "New template"}
        onClose={() => edit(null)}
        footer={
          <>
            <Button onClick={() => edit(null)}>Cancel</Button>
            <Button kind="primary" disabled={!draft?.name.trim() || !draft.instructions.trim()} onClick={() => void save()}>
              Save template
            </Button>
          </>
        }
      >
        {draft && (
          <div className="grid gap-4">
            <Field label="Name">{(p) => <Input {...p} autoFocus maxLength={80} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />}</Field>
            <Field label="Start from" hint={catalog.modes.find((m) => m.id === draft.mode)?.description}>
              {(p) => (
                <Select {...p} value={draft.mode} onChange={(e) => setDraft({ ...draft, mode: e.target.value })}>
                  {catalog.modes.filter((m) => m.needs_ai).map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </Select>
              )}
            </Field>
            <Field label="Instructions" hint="VoiceFlow still follows its rule of not adding facts you didn’t say." error={error}>
              {(p) => <TextArea {...p} rows={6} maxLength={4000} value={draft.instructions} onChange={(e) => setDraft({ ...draft, instructions: e.target.value })} />}
            </Field>
          </div>
        )}
      </Dialog>
      <Dialog
        open={!!removing}
        title={`Delete “${removing?.name}”?`}
        onClose={() => setRemoving(null)}
        footer={
          <>
            <Button onClick={() => setRemoving(null)}>Keep it</Button>
            <Button kind="danger" onClick={() => void attempt(async () => { await api.deleteTemplate(removing!.id); setRemoving(null); say("Deleted"); await load(); })}>
              Delete
            </Button>
          </>
        }
      >
        <p>Text you already wrote with it stays as it is.</p>
      </Dialog>
    </>
  );
}
