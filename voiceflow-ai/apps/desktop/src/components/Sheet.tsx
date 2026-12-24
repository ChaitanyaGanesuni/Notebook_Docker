import { cx } from "@voiceflow/ui";
import { motion } from "framer-motion";
import type { ReactNode } from "react";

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
