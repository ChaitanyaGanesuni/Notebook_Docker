import { Button, Mark, applyTheme, cx } from "@voiceflow/ui";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { BarChart3, BookA, Clock, FileText, LayoutTemplate, Mic, Settings as Cog, Users, X } from "lucide-react";
import { useEffect, type ComponentType } from "react";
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
import { useElapsed } from "./components/Recorder";
import { connect, useApp, type Page } from "./store";

const PAGES: { id: Page; label: string; icon: typeof Mic; view: ComponentType }[] = [
  { id: "dictate", label: "Dictate", icon: Mic, view: Dictate },
  { id: "history", label: "History", icon: Clock, view: History },
  { id: "documents", label: "Documents", icon: FileText, view: Documents },
  { id: "meetings", label: "Meetings", icon: Users, view: Meetings },
  { id: "templates", label: "Templates", icon: LayoutTemplate, view: Templates },
  { id: "dictionary", label: "Dictionary", icon: BookA, view: Dictionary },
  { id: "usage", label: "Usage", icon: BarChart3, view: Usage },
  { id: "settings", label: "Settings", icon: Cog, view: Settings },
];

export function App() {
  const { boot, bootError, refresh, page } = useApp();
  useEffect(connect, []);
  const theme = boot?.settings.theme ?? "paper";
  useEffect(() => applyTheme(theme), [theme]);

  if (!boot) {
    return (
      <main className="grid h-full place-items-center p-8">
        {bootError ? (
          <div className="grid max-w-[46ch] justify-items-start gap-4" role="alert">
            <h1 className="text-2xl">VoiceFlow AI could not open your data</h1>
            <p>{bootError}</p>
            <Button kind="primary" onClick={() => void refresh()}>
              Try again
            </Button>
          </div>
        ) : (
          <Mark size={44} className="animate-pulse text-accent" />
        )}
      </main>
    );
  }
  if (!boot.settings.onboarded) return <Framed><Onboarding /></Framed>;
  const View = PAGES.find((p) => p.id === page)!.view;
  return (
    <Framed>
      <div className="grid h-full grid-cols-[11.5rem_minmax(0,1fr)]">
        <Nav />
        <main className="min-w-0 overflow-y-auto">
          <motion.div key={page} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} className="flex min-h-full flex-col p-6 pl-2">
            <View />
          </motion.div>
        </main>
      </div>
    </Framed>
  );
}

function Framed({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      {children}
      <Toasts />
    </MotionConfig>
  );
}

function Nav() {
  const { page, go, session } = useApp();
  const elapsed = useElapsed(session);
  const live = session?.phase === "recording" || session?.phase === "paused";
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5 p-3 pt-5">
      <div className="mb-5 flex items-center gap-2 px-2.5">
        <Mark size={26} className="text-accent" />
        <span className="font-serif text-lg font-semibold">VoiceFlow</span>
      </div>
      {PAGES.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          aria-current={page === id ? "page" : undefined}
          onClick={() => go(id)}
          className={cx("flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left font-semibold transition", page === id ? "bg-sheet text-ink shadow-sheet" : "text-soft hover:text-ink", id === "settings" && "mt-auto")}
        >
          <Icon size={17} aria-hidden="true" />
          {label}
          {/* Recording is always visible, whichever page is open. */}
          {id === "dictate" && live && <span className="ml-auto text-sm text-voice tabular-nums">{clock(elapsed)}</span>}
        </button>
      ))}
    </nav>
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
    <div className="pointer-events-none fixed inset-x-0 bottom-5 z-50 flex justify-center px-6">
      <AnimatePresence mode="wait">
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            role={toast.tone === "error" ? "alert" : "status"}
            className={cx("pointer-events-auto flex max-w-[60ch] items-center gap-3 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sheet", toast.tone === "error" ? "bg-voice text-voice-ink" : "bg-ink text-sheet")}
          >
            {toast.text}
            <button type="button" aria-label="Dismiss" onClick={clearToast} className="opacity-70 hover:opacity-100">
              <X size={15} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
