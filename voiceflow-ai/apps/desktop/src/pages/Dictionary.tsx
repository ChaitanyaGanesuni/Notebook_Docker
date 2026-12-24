import { Button, Empty, Field, IconButton, Input } from "@voiceflow/ui";
import { Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { api, toError, type Term } from "../api";
import { attempt, useApp } from "../store";

const BLANK = { id: null as string | null, term: "", aliases: "" };

export function Dictionary() {
  const { say, dataVersion } = useApp();
  const [items, setItems] = useState<Term[] | null>(null);
  const [draft, setDraft] = useState(BLANK);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const l = await attempt(api.terms);
    if (l) setItems(l);
  }, []);
  useEffect(() => void load(), [load, dataVersion]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.saveTerm(draft.id, draft.term, draft.aliases.split(",").map((a) => a.trim()).filter(Boolean));
      say(draft.id ? `Saved “${draft.term.trim()}”` : `Added “${draft.term.trim()}”`);
      setDraft(BLANK);
      setError(null);
      await load();
    } catch (err) {
      setError(toError(err).message);
    }
  };

  return (
    <div className="grid max-w-4xl gap-6">
      <header>
        <h1 className="text-3xl">Dictionary</h1>
        <p className="mt-1 max-w-[62ch] text-soft">Names and terms that speech recognition gets wrong. VoiceFlow listens for them, and fixes the misspellings you list.</p>
      </header>
      <form onSubmit={(e) => void save(e)} className="grid items-start gap-4 sm:grid-cols-[1fr_1.4fr_auto]">
        <Field label="Correct spelling" error={error}>
          {(p) => <Input {...p} value={draft.term} maxLength={80} placeholder="Kubernetes" onChange={(e) => setDraft({ ...draft, term: e.target.value })} />}
        </Field>
        <Field label="Often heard as" hint="Optional. Separate with commas.">
          {(p) => <Input {...p} value={draft.aliases} placeholder="cooper netties, kuber nets" onChange={(e) => setDraft({ ...draft, aliases: e.target.value })} />}
        </Field>
        <div className="flex gap-2 sm:pt-[1.65rem]">
          <Button kind="primary" type="submit" className="min-h-[42px]" disabled={!draft.term.trim()}>
            {draft.id ? "Save" : "Add"}
          </Button>
          {draft.id && (
            <Button className="min-h-[42px]" onClick={() => (setDraft(BLANK), setError(null))}>
              Cancel
            </Button>
          )}
        </div>
      </form>
      {items?.length === 0 ? (
        <Empty title="No terms yet">Add product names, colleagues’ names and technical words. They apply to every new dictation.</Empty>
      ) : (
        <ul className="paper divide-y divide-rule rounded-2xl border border-rule">
          {items?.map((t) => (
            <li key={t.id} className="flex items-center gap-3 px-5 py-2.5">
              <span className="w-48 truncate font-serif text-[1.05rem] font-semibold">{t.term}</span>
              <span className="min-w-0 flex-1 truncate text-soft">{t.aliases.length ? `instead of ${t.aliases.join(", ")}` : ""}</span>
              <IconButton label={`Edit ${t.term}`} onClick={() => (setDraft({ id: t.id, term: t.term, aliases: t.aliases.join(", ") }), setError(null))}>
                <Pencil size={16} />
              </IconButton>
              <IconButton
                label={`Delete ${t.term}`}
                onClick={() =>
                  void attempt(async () => {
                    await api.deleteTerm(t.id);
                    if (draft.id === t.id) setDraft(BLANK);
                    say(`Removed “${t.term}”`);
                    await load();
                  })
                }
              >
                <Trash2 size={16} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
