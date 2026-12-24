import { Button, Mark, SPRING, ThemeButton, Toasts, VoiceMark, applyTheme, cx } from "@voiceflow/ui";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Settings as Cog, Square } from "lucide-react";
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
  const { boot, bootError, refresh, page, toast, clearToast } = useApp();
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
      <Toasts toast={toast} onClear={clearToast} />
    </MotionConfig>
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
        <Theme />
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

function Theme() {
  const { boot, patch } = useApp();
  return (
    <ThemeButton
      theme={boot?.settings.theme ?? "system"}
      onTheme={(theme) => {
        useApp.setState((s) => ({ boot: { ...s.boot!, settings: { ...s.boot!.settings, theme } } }));
        void patch({ theme });
      }}
    />
  );
}
