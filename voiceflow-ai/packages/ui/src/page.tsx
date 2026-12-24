import { AnimatePresence, motion } from "framer-motion";
import { Check, MoonStar, SunMedium, Users, X } from "lucide-react";
import { useEffect, type CSSProperties, type MouseEvent, type ReactNode } from "react";
import { cx } from "./controls";
import { when } from "./format";
import { Scene } from "./Scene";
import { isDark, turnTheme, type Theme } from "./theme";

/** The heading of a page. */
export function PageHead({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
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

/** A sheet of paper that rises over the page. Text is always read and edited on one. */
export function Sheet({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <motion.div
      initial={{ y: "70%", opacity: 0.4 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: "100%", transition: { duration: 0.28, ease: "easeIn" } }}
      transition={{ type: "spring", stiffness: 130, damping: 21 }}
      className={cx("paper !fixed inset-x-0 top-20 bottom-0 z-[4] rounded-t-[2rem] shadow-lift", className)}
    >
      {/* The scrolling is inside: Chromium leaves transparent corners when one element both scrolls and has round corners. */}
      <div className="flex h-full flex-col overflow-y-auto px-[max(4vw,2rem)] pt-6 pb-5">{children}</div>
    </motion.div>
  );
}

/** A document as a small sheet with its real text on it. */
export function PageCard({ doc, index = 0, onOpen }: { doc: { title: string; content: string; kind: string; updated_at: string }; index?: number; onOpen: () => void }) {
  return (
    <li className="rise" style={{ "--i": index } as CSSProperties}>
      <button type="button" onClick={onOpen} className="group grid w-full gap-3 rounded-2xl text-left">
        <span className="paper relative block aspect-[4/5] overflow-hidden rounded-xl border border-rule p-5 shadow-sheet transition duration-300 ease-out group-hover:-translate-y-2 group-hover:-rotate-1 group-hover:shadow-lift">
          <Lines text={doc.content} />
          <span className="absolute inset-x-0 bottom-0 h-16 rounded-b-xl bg-linear-to-t from-sheet to-transparent" />
        </span>
        <span className="px-1">
          <span className="line-clamp-2 font-serif text-lg leading-snug font-medium">{doc.title || "Untitled"}</span>
          <span className="flex items-center gap-1.5 text-sm text-soft">
            {doc.kind === "meeting" && <Users size={13} aria-label="Meeting" />}
            {when(doc.updated_at)}
          </span>
        </span>
      </button>
    </li>
  );
}

/** The first lines of a text, with headings and lists drawn as such. */
function Lines({ text }: { text: string }) {
  const lines = text.split("\n").filter((l) => l.trim()).slice(0, 16);
  if (!lines.length) return <span className="font-serif text-sm text-soft italic">Empty page</span>;
  return (
    <span className="grid gap-1.5 font-serif text-[0.72rem] leading-[1.5]" aria-hidden="true">
      {lines.map((l, i) => {
        const heading = /^#+\s/.test(l);
        const item = /^\s*[-*]\s(\[.\]\s)?/.exec(l);
        return (
          <span key={i} className={cx("block", heading && "pt-1 text-[0.86rem] font-semibold", item && "relative pl-3 before:absolute before:top-[0.5em] before:left-0.5 before:size-1 before:rounded-full before:bg-accent")}>
            {l.replace(/^#+\s*/, "").replace(/^\s*[-*]\s(\[.\]\s)?/, "")}
          </span>
        );
      })}
    </span>
  );
}

/** The voice line under the open page. It slides to the next page and redraws itself. */
export function VoiceMark() {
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

/** Changes between the two looks. The new one spreads from the button. */
export function ThemeButton({ theme, onTheme }: { theme: Theme; onTheme: (next: Theme) => void }) {
  const dark = theme === "dark" || (theme === "system" && isDark());
  const Icon = dark ? SunMedium : MoonStar;
  const label = dark ? "Use Warm Paper" : "Use Modern Dark";
  const turn = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const next = dark ? "paper" : "dark";
    turnTheme(next, { x: r.left + r.width / 2, y: r.top + r.height / 2 }, () => onTheme(next));
  };
  return (
    <button type="button" aria-label={label} title={label} onClick={turn} className="grid size-10 place-items-center overflow-hidden rounded-full transition-colors hover:bg-raised/70">
      <motion.span key={label} initial={{ rotate: -80, scale: 0.4, opacity: 0 }} animate={{ rotate: 0, scale: 1, opacity: 1 }}>
        <Icon size={19} />
      </motion.span>
    </button>
  );
}

export interface Toast {
  id: number;
  text: string;
  tone: "info" | "error";
}

/** Short messages at the bottom of the window. Errors stay longer. */
export function Toasts({ toast, onClear }: { toast: Toast | null; onClear: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClear, toast.tone === "error" ? 9000 : 2600);
    return () => clearTimeout(t);
  }, [toast, onClear]);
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
            <button type="button" aria-label="Dismiss" onClick={onClear} className="grid size-6 place-items-center rounded-full opacity-70 transition hover:opacity-100">
              <X size={15} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const THEMES: { id: Theme; label: string }[] = [
  { id: "paper", label: "Warm Paper" },
  { id: "dark", label: "Modern Dark" },
  { id: "system", label: "Match system" },
];

/** The looks as small landscapes to choose from. */
export function ThemePicker({ value, onChange }: { value: Theme; onChange: (t: Theme, at: { x: number; y: number }) => void }) {
  const view = (dark: boolean) => (
    <Scene
      mode="idle"
      horizon={0.6}
      scale={0.34}
      className={cx("size-full", dark ? "theme-dark" : "theme-paper")}
      middle={<span className="sun !absolute top-[26%] left-[62%] z-[1] size-9" aria-hidden="true" />}
    />
  );
  return (
    <div role="radiogroup" aria-label="Theme" className="grid gap-4 sm:grid-cols-3">
      {THEMES.map((t) => (
        <button key={t.id} type="button" role="radio" aria-checked={value === t.id} aria-label={t.label} onClick={(e) => onChange(t.id, { x: e.clientX, y: e.clientY })} className="group grid gap-2.5 rounded-2xl text-left">
          <span className={cx("relative block h-32 overflow-hidden rounded-2xl ring-2 transition duration-300 ease-out group-hover:-translate-y-1", value === t.id ? "shadow-lift ring-accent" : "ring-rule")}>
            {t.id === "system" ? (
              <>
                {view(false)}
                <span className="absolute inset-0 [clip-path:polygon(56%_0,100%_0,100%_100%,44%_100%)]">{view(true)}</span>
              </>
            ) : (
              view(t.id === "dark")
            )}
          </span>
          <span className="flex items-center gap-2 px-1 font-semibold">
            {t.label}
            {value === t.id && <Check size={16} className="text-accent" aria-hidden="true" />}
          </span>
        </button>
      ))}
    </div>
  );
}
