import { Button, Empty, IconButton, cx } from "@voiceflow/ui";
import { AnimatePresence, motion } from "framer-motion";
import { Pencil, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { PageHead } from "../App";
import { api, toError, type Term } from "../api";
import { attempt, useApp } from "../store";

const BLANK = { id: null as string | null, term: "", aliases: "" };

export function Dictionary() {
  const { say, dataVersion } = useApp();
  const [items, setItems] = useState<Term[] | null>(null);
  const [draft, setDraft] = useState(BLANK);
  const first = useRef<HTMLInputElement>(null);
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

  const letters = new Map<string, Term[]>();
  for (const t of items ?? []) {
    const l = t.term[0]!.toUpperCase();
    letters.set(l, [...(letters.get(l) ?? []), t]);
  }
  let place = 0;

  return (
    <>
      <PageHead title="Dictionary">Names and terms that speech recognition gets wrong. VoiceFlow listens for them, and fixes the misspellings you list.</PageHead>
      <form onSubmit={(e) => void save(e)} className="rise paper mb-9 rounded-3xl border border-rule px-8 py-7 shadow-sheet" style={{ "--i": 1 } as React.CSSProperties}>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5">
          <p className="min-w-0 flex-1 basis-96 font-serif text-[2rem] leading-[1.45] tracking-[-0.02em]">
            Write <input ref={first} className="blank" aria-label="Correct spelling" aria-invalid={error ? true : undefined} aria-describedby={error ? "term-error" : undefined} value={draft.term} maxLength={80} placeholder="Kubernetes" onChange={(e) => setDraft({ ...draft, term: e.target.value })} /> when you hear{" "}
            <input className="blank" aria-label="Often heard as, separated with commas" value={draft.aliases} placeholder="cooper netties, kuber nets" onChange={(e) => setDraft({ ...draft, aliases: e.target.value })} />.
          </p>
          <div className="flex gap-2">
            <Button kind="primary" type="submit" className="min-h-11 !px-6" disabled={!draft.term.trim()}>
              {draft.id ? "Save" : "Add"}
            </Button>
            {draft.id && (
              <Button className="min-h-11" onClick={() => (setDraft(BLANK), setError(null))}>
                Cancel
              </Button>
            )}
          </div>
        </div>
        <p id="term-error" role={error ? "alert" : undefined} className={cx("mt-2 text-sm", error ? "text-voice" : "text-soft")}>
          {error ?? "The second part is optional. Separate several with commas."}
        </p>
      </form>
      {items?.length === 0 ? (
        <Empty title="No terms yet">Add product names, colleagues’ names and technical words. They apply to every new dictation.</Empty>
      ) : (
        <div className="gap-12 md:columns-2">
          {[...letters].map(([letter, list]) => (
            <section key={letter} className="mb-7 grid break-inside-avoid grid-cols-[3.5rem_minmax(0,1fr)] border-t border-rule pt-3">
              <h2 className="text-5xl font-light text-accent" aria-hidden="true">
                {letter}
              </h2>
              <ul>
                <AnimatePresence initial={false}>
                  {list.map((t) => (
                    <motion.li key={t.id} exit={{ opacity: 0, height: 0 }} className="rise group flex items-start gap-2 py-1" style={{ "--i": place++ } as React.CSSProperties}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-serif text-2xl leading-snug font-medium tracking-[-0.01em]">{t.term}</span>
                        {t.aliases.length > 0 && <span className="block font-serif text-soft italic">not {t.aliases.join(", ")}</span>}
                      </span>
                      <span className="flex opacity-0 transition-opacity duration-200 group-focus-within:opacity-100 group-hover:opacity-100">
                        <IconButton
                          label={`Edit ${t.term}`}
                          onClick={() => {
                            setDraft({ id: t.id, term: t.term, aliases: t.aliases.join(", ") });
                            setError(null);
                            first.current?.focus();
                          }}
                        >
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
                      </span>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
