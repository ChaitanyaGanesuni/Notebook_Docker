import { Button, Dialog, Empty, Field, IconButton, Input, Select, TextArea } from "@voiceflow/ui";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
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
    <div className="grid max-w-4xl gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl">Templates</h1>
          <p className="mt-1 max-w-[60ch] text-soft">Instructions you use often. Pick one before you dictate, or apply it to text you already have.</p>
        </div>
        <Button kind="primary" onClick={() => edit(BLANK)}>
          <Plus size={16} /> New template
        </Button>
      </header>
      {items?.length === 0 && <Empty title="No templates yet">Create one for text you write again and again, such as a status update or a support reply.</Empty>}
      <ul className="grid gap-3">
        {items?.map((t) => {
          const chosen = settings.template_id === t.id;
          return (
            <li key={t.id} className="paper grid gap-3 rounded-2xl border border-rule p-5 sm:grid-cols-[1fr_auto]">
              <div className="min-w-0">
                <h2 className="text-lg">{t.name}</h2>
                <p className="text-sm text-soft">Based on {modeLabel(catalog, t.mode)}</p>
                <p className="mt-2 line-clamp-3 max-w-[70ch] whitespace-pre-line">{t.instructions}</p>
              </div>
              <div className="flex items-start gap-1">
                <Button
                  kind={chosen ? "primary" : "quiet"}
                  aria-pressed={chosen}
                  disabled={!has_ai}
                  title={has_ai ? undefined : "Templates need an AI provider"}
                  onClick={() => void patch({ template_id: chosen ? null : t.id }).then((ok) => ok && say(chosen ? "Dictation is back to your usual form" : `Dictation now uses “${t.name}”`))}
                >
                  {chosen ? "In use" : "Use for dictation"}
                </Button>
                <IconButton label={`Edit ${t.name}`} onClick={() => edit(t)}>
                  <Pencil size={16} />
                </IconButton>
                <IconButton label={`Delete ${t.name}`} onClick={() => setRemoving(t)}>
                  <Trash2 size={16} />
                </IconButton>
              </div>
            </li>
          );
        })}
      </ul>
      {!has_ai && !!items?.length && (
        <p className="text-sm text-soft">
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
    </div>
  );
}
