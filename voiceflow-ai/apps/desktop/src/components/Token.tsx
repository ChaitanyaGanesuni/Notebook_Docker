import { AnimatePresence, motion } from "framer-motion";
import type { ReactNode } from "react";

/** A choice written into a sentence. The word on the page is the control. */
export function Token({ label, value, shown, onChange, disabled, children }: { label: string; value: string; shown: string; onChange: (v: string) => void; disabled?: boolean; children: ReactNode }) {
  return (
    <span className="token">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={shown} aria-hidden="true" className="inline-block" initial={{ opacity: 0, y: "0.45em", filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: "-0.45em", filter: "blur(4px)" }} transition={{ duration: 0.28 }}>
          {shown}
        </motion.span>
      </AnimatePresence>
      <select aria-label={label} className="select" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
    </span>
  );
}

/** A shortcut drawn as keys. */
export function Keys({ shortcut, down = false }: { shortcut: string; down?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5" aria-label={shortcut.split("+").join(" + ")} role="img">
      {shortcut.split("+").map((k) => (
        <kbd key={k} className="key" data-down={down ? "" : undefined} aria-hidden="true">
          {k === "Control" ? "Ctrl" : k === "Super" ? "Win" : k}
        </kbd>
      ))}
    </span>
  );
}
