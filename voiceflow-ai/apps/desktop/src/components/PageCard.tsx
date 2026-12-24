import { cx } from "@voiceflow/ui";
import { Users } from "lucide-react";
import type { Doc } from "../api";
import { when } from "../format";

/** A document as a small sheet with its real text on it. */
export function PageCard({ doc, index = 0, onOpen }: { doc: Doc; index?: number; onOpen: () => void }) {
  return (
    <li className="rise" style={{ "--i": index } as React.CSSProperties}>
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
