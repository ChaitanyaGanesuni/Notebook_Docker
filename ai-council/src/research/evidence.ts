import type { Source } from "@/lib/types";

export interface EvidenceItem {
  claim: string;
  type: "verified_fact" | "interpretation" | "estimate" | "unverified_assumption";
  source_ids: string[];
}

export interface EvidenceAudit {
  /** Citations of sources that were never retrieved. */
  unknownCitations: number;
  /** "Facts" with no real source, relabelled as unverified. */
  downgraded: number;
  /** Links that no source contained, removed from the text. */
  removedLinks: number;
}

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"')\]]+/gi;

/**
 * Enforces honesty about sources on any agent output, whatever the model
 * claimed. A fact without a retrieved source is not a fact, and a link nobody
 * retrieved is removed.
 */
export function enforceEvidence<T>(output: T, sources: Source[]): { output: T; audit: EvidenceAudit } {
  const refs = new Map(sources.map((s) => [s.ref.toUpperCase(), s.ref]));
  const urls = sources.map((s) => normaliseUrl(s.url));
  const audit: EvidenceAudit = { unknownCitations: 0, downgraded: 0, removedLinks: 0 };

  const visit = (value: unknown): unknown => {
    if (typeof value === "string") {
      return value.replace(URL_PATTERN, (link) => {
        const bare = link.replace(/[.,;:]+$/, "");
        if (urls.includes(normaliseUrl(bare))) return link;
        audit.removedLinks++;
        return "[link removed: not a retrieved source]";
      });
    }
    if (Array.isArray(value)) return value.map(visit);
    if (value && typeof value === "object") {
      const entries = Object.entries(value).map(([key, inner]) => [key, visit(inner)] as const);
      const record = Object.fromEntries(entries) as Record<string, unknown>;
      return isEvidence(record) ? checkItem(record) : record;
    }
    return value;
  };

  const checkItem = (item: EvidenceItem): EvidenceItem => {
    const cited = [...new Set(item.source_ids.map((id) => refs.get(id.trim().replace(/^\[|\]$/g, "").toUpperCase())))];
    const valid = cited.filter((id): id is string => id !== undefined);
    audit.unknownCitations += item.source_ids.length - item.source_ids.filter((id) => refs.has(id.trim().replace(/^\[|\]$/g, "").toUpperCase())).length;
    if (item.type === "verified_fact" && valid.length === 0) {
      audit.downgraded++;
      return { claim: item.claim, type: "unverified_assumption", source_ids: [] };
    }
    return { ...item, source_ids: valid };
  };

  return { output: visit(output) as T, audit };
}

function isEvidence(value: Record<string, unknown>): value is Record<string, unknown> & EvidenceItem {
  return typeof value.claim === "string" && typeof value.type === "string" && Array.isArray(value.source_ids);
}

function normaliseUrl(url: string): string {
  return url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/+$/, "");
}
