import { Button, Mark, SPRING, applyTheme, cx, isDark, turnTheme } from "@voiceflow/ui";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { MoonStar, Settings as Cog, Square, SunMedium, X } from "lucide-react";
import { useEffect, type ComponentType } from "react";
import { api } from "./api";
import { useElapsed } from "./components/Recorder";
import { clock } from "./format";
import { Dictate } from "./pages/Dictate";
import { Dictionary } from "./pages/Dictionary";
import { Documents } from "./pages/Documents";
import { History } from "./pages/History";
import { Meetings } from "./pages/Meetings";
import { Onboarding } from "./pages/Onboarding";
import { Settings } from "./pages/Settings";
import { Templates } from "./pages/Templates";
import { Usage } from "./pages/Usage";
import { attempt, connect, useApp, type Page } from "./store";

const PAGES: { id: Page; label: string; view: ComponentType }[] = [
  { id: "dictate", label: "Dictate", view: Dictate },
  { id: "history", label: "History", view: History },
  { id: "documents", label: "Documents", view: Documents },
  { id: "meetings", label: "Meetings", view: Meetings },
  { id: "templates", label: "Templates", view: Templates },
  { id: "dictionary", label: "Dictionary", view: Dictionary },
  { id: "usage", label: "Usage", view: Usage },
];

export function App() {
  const { boot, bootError, refresh, page } = useApp();
  useEffect(connect, []);
  const theme = boot?.settings.theme ?? "paper";
  // The title bar belongs to Windows, so it is coloured from there.
  useEffect(() => applyTheme(theme, (dark) => void api.tintFrame(dark).catch(() => {})), [theme]);

  if (!boot) {
    return (
      <main className="grid h-full place-items-center p-8">
        {bootError ? (
          <div className="rise grid max-w-[46ch] justify-items-start gap-4" role="alert">
            <h1 className="text-3xl">VoiceFlow AI could not open your data</h1>
            <p>{bootError}</p>
            <Button kind="primary" onClick={() => void refresh()}>
              Try again
            </Button>
          </div>
        ) : (
          <Mark size={52} className="animate-pulse text-accent" />
        )}
      </main>
    );
  }
  const View = page === "settings" ? Settings : PAGES.find((p) => p.id === page)!.view;
  return (
    <MotionConfig reducedMotion="user" transition={SPRING}>
      {boot.settings.onboarded ? (
        <div className="relative h-full">
          <main key={page} className="h-full overflow-y-auto">
            {/* Dictate fills the window. Other pages start below the bar. */}
            {page === "dictate" ? (
              <View />
            ) : (
              <div className="mx-auto flex min-h-full max-w-6xl flex-col px-8 pt-24 pb-10">
                <View />
              </div>
            )}
          </main>
          <Bar />
        </div>
      ) : (
        <Onboarding />
      )}
      <Toasts />
    </MotionConfig>
  );
}

/** The heading of a page. */
export function PageHead({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="rise flex flex-wrap items-end justify-between gap-x-6 gap-y-4 pb-7">
      <div>
        <h1 className="text-5xl tracking-[-0.025em]">{title}</h1>
        {children && <p className="mt-2 max-w-[58ch] text-soft">{children}</p>}
      </div>
      {action}
    </header>
  );
}

function Bar() {
  const { page, go, session } = useApp();
  const live = session?.phase === "recording" || session?.phase === "paused";
  return (
    <header className={cx("absolute inset-x-0 top-0 z-20 flex h-16 items-center gap-1 px-5", page !== "dictate" && "bg-linear-to-b from-desk from-70% to-transparent")}>
      <div className="mr-3 flex items-center gap-2">
        <Mark size={30} className="text-accent" />
        <span className="font-serif text-xl font-semibold tracking-[-0.02em] max-[980px]:sr-only">VoiceFlow</span>
      </div>
      <nav aria-label="Main" className="flex items-center">
        {PAGES.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-current={page === id ? "page" : undefined}
            onClick={() => go(id)}
            className={cx("relative h-10 rounded-full px-3 text-[0.94rem] font-semibold transition-colors duration-200", page === id ? "text-ink" : "text-ink/65 hover:text-ink")}
          >
            {label}
            {page === id && <VoiceMark />}
          </button>
        ))}
      </nav>
      <div className="ml-auto flex items-center gap-1">
        <AnimatePresence>{live && page !== "dictate" && <NowRecording key="live" />}</AnimatePresence>
        <ThemeButton />
        <button
          type="button"
          aria-label="Settings"
          title="Settings"
          aria-current={page === "settings" ? "page" : undefined}
          onClick={() => go("settings")}
          className={cx("group grid size-10 place-items-center rounded-full transition-colors", page === "settings" ? "bg-raised shadow-sheet" : "hover:bg-raised/70")}
        >
          <Cog size={19} className="transition-transform duration-500 ease-out group-hover:rotate-90" />
        </button>
      </div>
    </header>
  );
}

/** The voice line under the open page. It slides to the next page and redraws itself. */
function VoiceMark() {
  return (
    <motion.svg layoutId="voice-mark" className="absolute inset-x-3 bottom-0 h-2 w-[calc(100%-1.5rem)] text-accent" viewBox="0 0 60 8" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <motion.path
        d="M1 4c3 0 3-3 6-3s4 6 8 6 4-5.5 7.5-5.5S26.5 6 30 6s4-4 7-4 3.5 3 6 3 3-1 5.5-1H59"
        initial={{ pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.55, ease: "easeOut" }}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </motion.svg>
  );
}

/** A recording is always visible, and can be stopped, whichever page is open. */
function NowRecording() {
  const { session, go } = useApp();
  const elapsed = useElapsed(session);
  const paused = session?.phase === "paused";
  return (
    <motion.div initial={{ opacity: 0, scale: 0.8, x: 20 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.8, x: 20 }} className="mr-1 flex items-center rounded-full bg-voice text-voice-ink shadow-sheet">
      <button type="button" onClick={() => go("dictate")} className="flex h-9 items-center gap-2 rounded-full pr-2 pl-3.5 text-sm font-semibold tabular-nums">
        <span className={cx("size-2 rounded-full bg-current", !paused && "animate-pulse")} aria-hidden="true" />
        <span className="max-lg:sr-only">{paused ? "Paused" : "Recording"}</span> {clock(elapsed)}
      </button>
      <button type="button" aria-label="Stop recording" title="Stop recording" onClick={() => void attempt(api.stop)} className="mr-1 grid size-7 place-items-center rounded-full bg-voice-ink text-voice transition-transform hover:scale-110">
        <Square size={11} fill="currentColor" />
      </button>
    </motion.div>
  );
}

function ThemeButton() {
  const patch = useApp((s) => s.patch);
  const theme = useApp((s) => s.boot?.settings.theme);
  const dark = theme === "dark" || (theme === "system" && isDark());
  const Icon = dark ? SunMedium : MoonStar;
  const label = dark ? "Use Warm Paper" : "Use Modern Dark";
  const turn = (e: React.MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const next = dark ? "paper" : "dark";
    turnTheme(next, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, () => {
      const boot = useApp.getState().boot!;
      useApp.setState({ boot: { ...boot, settings: { ...boot.settings, theme: next } } });
    });
    void patch({ theme: next });
  };
  return (
    <button type="button" aria-label={label} title={label} onClick={turn} className="grid size-10 place-items-center overflow-hidden rounded-full transition-colors hover:bg-raised/70">
      <motion.span key={label} initial={{ rotate: -80, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }}>
        <Icon size={19} />
      </motion.span>
    </button>
  );
}

function Toasts() {
  const { toast, clearToast } = useApp();
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, toast.tone === "error" ? 9000 : 2600);
    return () => clearTimeout(t);
  }, [toast, clearToast]);
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-6">
      <AnimatePresence mode="popLayout">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 34, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96, transition: { duration: 0.16 } }}
            role={toast.tone === "error" ? "alert" : "status"}
            className={cx("pointer-events-auto flex max-w-[60ch] items-center gap-3 rounded-full py-2.5 pr-3 pl-5 text-sm font-semibold shadow-lift", toast.tone === "error" ? "bg-voice text-voice-ink" : "bg-ink text-sheet")}
          >
            {toast.text}
            <button type="button" aria-label="Dismiss" onClick={clearToast} className="grid size-6 place-items-center rounded-full opacity-70 transition hover:opacity-100">
              <X size={15} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
