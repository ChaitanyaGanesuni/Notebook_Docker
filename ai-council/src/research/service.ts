import type { ResearchQuery, Source } from "@/lib/types";
import { CouncilError } from "@/providers/errors";
import { fetchPublicText, parsePublicUrl } from "@/security/network";
import { cleanUntrusted } from "@/security/untrusted";
import { pageText, publishedDate, relevantPassages } from "./extract";
import { assessSource } from "./quality";
import type { ResearchProvider, SearchHit } from "./types";

const EXCERPT_LENGTH = 1400;
const PAGES_PER_QUERY = 2;

export interface GatherInput {
  provider: ResearchProvider;
  queries: string[];
  phase: "brief" | "follow_up";
  existing: Source[];
  maxSources: number;
  signal: AbortSignal;
  /** Opening pages gives better excerpts. Disabled in tests that have no web. */
  readPages?: boolean;
}

/** Runs searches, reads the best pages and returns excerpts with their provenance. */
export async function gatherSources(input: GatherInput): Promise<{ sources: Source[]; queries: ResearchQuery[] }> {
  const seen = new Set(input.existing.map((s) => canonical(s.url)));
  const sources: Source[] = [];
  const queries: ResearchQuery[] = [];

  for (const query of input.queries) {
    if (input.signal.aborted) throw new CouncilError("aborted", "The search was stopped.");
    const room = input.maxSources - input.existing.length - sources.length;
    if (room <= 0) break;

    let hits: SearchHit[] = [];
    let error: string | null = null;
    try {
      hits = await input.provider.search(query, { limit: 5, signal: input.signal });
    } catch (cause) {
      if (cause instanceof CouncilError && cause.kind === "aborted") throw cause;
      error = cause instanceof Error ? cause.message : "The search failed.";
    }

    const fresh = hits.filter((hit) => {
      const url = parsePublicUrl(hit.url);
      if (!url) return false;
      const key = canonical(hit.url);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    // Spread the budget so one query cannot use up every slot.
    const chosen = fresh.slice(0, Math.min(3, room));
    const read = await Promise.all(chosen.map((hit, index) => readHit(hit, query, index < PAGES_PER_QUERY, input)));
    for (const entry of read) {
      if (!entry.excerpt) continue;
      sources.push({ ...entry, ref: `S${input.existing.length + sources.length + 1}` });
    }
    queries.push({
      query,
      provider: input.provider.label,
      phase: input.phase,
      resultCount: hits.length,
      error,
      createdAt: new Date().toISOString(),
    });
  }
  return { sources, queries };
}

async function readHit(hit: SearchHit, query: string, open: boolean, input: GatherInput): Promise<Omit<Source, "ref">> {
  let text = hit.content ?? hit.snippet;
  let published = hit.publishedAt;
  if (open && !hit.content && input.readPages !== false) {
    try {
      const page = await fetchPublicText(hit.url, { signal: input.signal, maxBytes: 600_000, timeoutMs: 12_000 });
      if (page) {
        const passages = relevantPassages(pageText(page.body), query, EXCERPT_LENGTH);
        if (passages.length > hit.snippet.length) text = passages;
        published ??= publishedDate(page.body);
      }
    } catch {
      // The search snippet is still a usable, citable excerpt.
    }
  }
  const excerpt = cleanUntrusted(text.length > EXCERPT_LENGTH ? relevantPassages(text, query, EXCERPT_LENGTH) || text : text, EXCERPT_LENGTH);
  const title = cleanUntrusted(hit.title, 200);
  return {
    url: hit.url,
    title: title.text,
    publisher: new URL(hit.url).hostname.replace(/^www\./, ""),
    publishedAt: published,
    retrievedAt: new Date().toISOString(),
    excerpt: excerpt.text,
    query,
    provider: input.provider.id,
    quality: assessSource(hit.url, published),
    flagged: excerpt.flagged || title.flagged,
  };
}

function canonical(url: string): string {
  return url.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/[#?].*$/, "").replace(/\/+$/, "");
}
