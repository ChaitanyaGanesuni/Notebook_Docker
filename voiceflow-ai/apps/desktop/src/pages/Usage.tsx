import { Button, Empty, Notice, PageHead, PlanDetails, RankedBars, RidgeChart, Segmented } from "@voiceflow/ui";
import { animate, motion, useReducedMotion } from "framer-motion";
import { useEffect, useState } from "react";
import { api, toError, type Analytics, type CloudUsage } from "../api";
import { languageLabel, modeLabel } from "../format";
import { attempt, useApp, useBoot } from "../store";

const day = (key: string) => new Date(`${key}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const month = (key: string) => new Date(`${key}-01T00:00:00`).toLocaleDateString(undefined, { month: "short", year: "numeric" });

export function saved(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  return minutes % 60 ? `${h} h ${minutes % 60} min` : `${h} h`;
}

export function Usage() {
  const { catalog } = useBoot();
  const { dataVersion, go } = useApp();
  const [a, setA] = useState<Analytics | null>(null);
  const [span, setSpan] = useState<"week" | "month" | "year">("month");

  useEffect(() => {
    void attempt(api.analytics).then((x) => x && setA(x));
  }, [dataVersion]);

  const days = a?.daily.slice(span === "week" ? -7 : -30) ?? [];
  const series = span === "year" ? (a?.monthly.slice(-12).map((c) => ({ ...c, label: month(c.key) })) ?? []) : days.map((c) => ({ ...c, label: day(c.key) }));

  return (
    <>
      <PageHead title="Usage" />
      {a && a.sessions === 0 ? (
        <Empty title="Nothing to count yet" action={<Button kind="primary" onClick={() => go("dictate")}>Go and say something</Button>}>
          After your first dictation you’ll see how much you’ve said, in which languages, and what you turned it into.
        </Empty>
      ) : (
        a && (
          <>
            {/* The sun is the time saved, and the hill is what was really said. */}
            <section className="rise relative overflow-hidden rounded-3xl border border-rule bg-linear-to-b from-(--sky-1) to-(--sky-2) shadow-sheet">
              <div className="relative z-[2] px-9 pt-8">
                <p className="font-serif text-[clamp(4rem,10vw,7.5rem)] leading-[0.95] font-light tracking-[-0.05em] tabular-nums">
                  <CountUp to={a.words} />
                </p>
                <p className="mt-2 font-serif text-2xl italic">
                  {a.words === 1 ? "word" : "words"} spoken in {a.sessions.toLocaleString()} {a.sessions === 1 ? "dictation" : "dictations"}
                </p>
              </div>
              {a.minutes_saved_estimate > 0 && (
                <motion.div initial={{ y: 220, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 45, damping: 15, delay: 0.1 }} className="sun !absolute top-7 right-[7%] z-[1] size-52 text-center">
                  <span className="px-6">
                    <span className="block font-serif text-[2rem] leading-none font-medium tracking-[-0.03em]">{saved(a.minutes_saved_estimate)}</span>
                    <span className="mt-1.5 block text-sm leading-snug font-semibold">
                      saved, an
                      <br />
                      estimate
                    </span>
                  </span>
                </motion.div>
              )}
              <div className="relative z-[2] -mt-1 px-9 pb-7">
                <RidgeChart title={span === "year" ? "Words per month" : "Words per day"} unit="Words" data={series} action={<Segmented label="Period" value={span} onChange={setSpan} options={[{ id: "week", label: "7 days" }, { id: "month", label: "30 days" }, { id: "year", label: "12 months" }]} />} />
              </div>
            </section>
            {a.minutes_saved_estimate > 0 && (
              <p className="max-w-[70ch] pt-4 text-sm text-soft">
                The time saved compares your speaking time with typing at {a.typing_wpm} words a minute, which you can{" "}
                <button type="button" className="font-semibold text-ink underline underline-offset-4" onClick={() => go("settings", "general")}>
                  change
                </button>
                .
              </p>
            )}
            <section className="grid gap-x-14 gap-y-10 py-10 md:grid-cols-2">
              <RankedBars title="What you turned them into" data={a.modes.slice(0, 8).map((c) => ({ ...c, label: modeLabel(catalog, c.key) }))} />
              <RankedBars title="Dictations by language" data={a.languages.map((c) => ({ ...c, label: c.key === "unknown" ? "Not detected" : languageLabel(catalog, c.key) }))} />
            </section>
          </>
        )
      )}
      <Plan />
    </>
  );
}

/** Counts up once when the page opens. */
function CountUp({ to }: { to: number }) {
  const [n, setN] = useState(0);
  const calm = useReducedMotion();
  useEffect(() => {
    if (calm) return setN(to);
    const c = animate(0, to, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => setN(Math.round(v)) });
    return () => c.stop();
  }, [to, calm]);
  return (
    <>
      <span aria-hidden="true">{n.toLocaleString()}</span>
      <span className="sr-only">{to.toLocaleString()}</span>
    </>
  );
}

export function Plan() {
  const { cloud_email } = useBoot();
  const go = useApp((s) => s.go);
  const [u, setU] = useState<CloudUsage | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setU(null);
    setError(null);
    if (cloud_email) api.cloudUsage().then(setU, (e) => setError(toError(e).message));
  }, [cloud_email]);

  return (
    <section className="grid gap-4 border-t border-rule pt-7">
      <h2 className="text-3xl">Your plan</h2>
      {!cloud_email && (
        <>
          <p className="max-w-[62ch]">You’re using VoiceFlow on this computer, without an account. Transcription here and AI through your own provider have no VoiceFlow limits.</p>
          <Button className="justify-self-start" onClick={() => go("settings", "account")}>
            Sign in to VoiceFlow Cloud
          </Button>
        </>
      )}
      {error && <Notice tone="error">Your plan could not be loaded. {error}</Notice>}
      {u && <PlanDetails u={u} />}
    </section>
  );
}
