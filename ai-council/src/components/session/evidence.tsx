import type { AnalysisOutput } from "@/orchestration/schemas";
import { EVIDENCE_LABELS, type EvidenceType, type Source } from "@/lib/types";
import { shortDate } from "@/lib/format";

const TONE: Record<EvidenceType, string> = {
  verified_fact: "border-link/50 text-link",
  interpretation: "border-line-strong text-soft",
  estimate: "border-accent/45 text-accent",
  unverified_assumption: "border-reject/45 text-reject",
};

export function EvidenceList({ items, sources }: { items: AnalysisOutput["evidence"]; sources: Source[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((item, i) => (
        <li key={i} className="prose-line">
          <span className={`mr-2 inline-block rounded border px-1.5 text-xs leading-5 font-semibold ${TONE[item.type]}`}>{EVIDENCE_LABELS[item.type]}</span>
          {item.claim}
          {item.source_ids.map((ref) => {
            const source = sources.find((s) => s.ref === ref);
            return source ? (
              <a key={ref} href={source.url} target="_blank" rel="noopener noreferrer nofollow" title={source.title} className="ml-1.5 text-link underline underline-offset-2">
                {ref}
              </a>
            ) : null;
          })}
        </li>
      ))}
    </ul>
  );
}

export function SourceList({ sources }: { sources: Source[] }) {
  return (
    <ul className="divide-y divide-line">
      {sources.map((s) => (
        <li key={s.ref} className="py-3 first:pt-0 last:pb-0">
          <p>
            <span className="mr-2 font-semibold text-link">{s.ref}</span>
            <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="font-medium underline decoration-line-strong underline-offset-4 hover:decoration-accent">
              {s.title}
            </a>
          </p>
          <p className="mt-1 text-sm text-faint">
            {s.publisher}, {s.publishedAt ? `published ${shortDate(s.publishedAt)}` : "no publication date"}, retrieved {shortDate(s.retrievedAt)}
          </p>
          <p className="text-sm text-faint">
            {{ strong: "Strong", moderate: "Moderate", weak: "Weak" }[s.quality.tier]} source: {s.quality.reasons.join(", ")}
          </p>
          {s.flagged && <p className="mt-1 text-sm text-reject">This page contained text that tried to instruct the council. It was removed.</p>}
        </li>
      ))}
    </ul>
  );
}
