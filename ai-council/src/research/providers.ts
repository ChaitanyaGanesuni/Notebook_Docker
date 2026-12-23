import { CouncilError, kindForStatus, redact } from "@/providers/errors";
import { stripHtml } from "./extract";
import type { ResearchProvider, SearchHit } from "./types";

const TIMEOUT_MS = 20_000;

async function getJson<T>(label: string, url: string, init: RequestInit, signal: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]) });
  } catch (error) {
    if (signal.aborted) throw new CouncilError("aborted", "The search was stopped.", { cause: error });
    throw new CouncilError("network", `Could not reach ${label}.`, { cause: error });
  }
  if (!response.ok) {
    const detail = redact((await response.text().catch(() => "")).slice(0, 200));
    throw new CouncilError(kindForStatus(response.status), `${label} answered ${response.status}. ${detail}`.trim(), { status: response.status });
  }
  return (await response.json()) as T;
}

const isoDate = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
};

export class TavilyResearch implements ResearchProvider {
  readonly id = "tavily" as const;
  readonly label = "Tavily";
  constructor(private readonly apiKey: string, private readonly baseURL = process.env.TAVILY_BASE_URL ?? "https://api.tavily.com") {}

  async search(query: string, { limit, signal }: { limit: number; signal: AbortSignal }): Promise<SearchHit[]> {
    const data = await getJson<{ results?: { url: string; title?: string; content?: string; raw_content?: string | null; published_date?: string }[] }>(
      this.label,
      `${this.baseURL}/search`,
      {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
        body: JSON.stringify({ query, max_results: limit, search_depth: "basic", include_raw_content: false }),
      },
      signal,
    );
    return (data.results ?? []).map((r) => ({
      url: r.url,
      title: r.title ?? r.url,
      snippet: r.content ?? "",
      content: r.raw_content ?? null,
      publishedAt: isoDate(r.published_date),
    }));
  }
}

export class BraveResearch implements ResearchProvider {
  readonly id = "brave" as const;
  readonly label = "Brave Search";
  constructor(private readonly apiKey: string, private readonly baseURL = process.env.BRAVE_BASE_URL ?? "https://api.search.brave.com") {}

  async search(query: string, { limit, signal }: { limit: number; signal: AbortSignal }): Promise<SearchHit[]> {
    const params = new URLSearchParams({ q: query, count: String(limit), extra_snippets: "true" });
    const data = await getJson<{ web?: { results?: { url: string; title?: string; description?: string; extra_snippets?: string[]; page_age?: string }[] } }>(
      this.label,
      `${this.baseURL}/res/v1/web/search?${params}`,
      { headers: { accept: "application/json", "x-subscription-token": this.apiKey } },
      signal,
    );
    return (data.web?.results ?? []).map((r) => ({
      url: r.url,
      title: stripHtml(r.title ?? r.url),
      snippet: stripHtml([r.description, ...(r.extra_snippets ?? [])].filter(Boolean).join("\n")),
      content: null,
      publishedAt: isoDate(r.page_age),
    }));
  }
}

export class SearxngResearch implements ResearchProvider {
  readonly id = "searxng" as const;
  readonly label = "SearXNG";
  constructor(private readonly baseURL: string) {}

  async search(query: string, { limit, signal }: { limit: number; signal: AbortSignal }): Promise<SearchHit[]> {
    const params = new URLSearchParams({ q: query, format: "json" });
    const data = await getJson<{ results?: { url: string; title?: string; content?: string; publishedDate?: string }[] }>(
      this.label,
      `${this.baseURL.replace(/\/+$/, "")}/search?${params}`,
      { headers: { accept: "application/json" } },
      signal,
    );
    return (data.results ?? []).slice(0, limit).map((r) => ({
      url: r.url,
      title: r.title ?? r.url,
      snippet: r.content ?? "",
      content: null,
      publishedAt: isoDate(r.publishedDate),
    }));
  }
}

/** Needs no key. Good for background facts, not for prices, competitors or news. */
export class WikipediaResearch implements ResearchProvider {
  readonly id = "wikipedia" as const;
  readonly label = "Wikipedia";
  constructor(private readonly baseURL = process.env.WIKIPEDIA_BASE_URL ?? "https://en.wikipedia.org") {}

  async search(query: string, { limit, signal }: { limit: number; signal: AbortSignal }): Promise<SearchHit[]> {
    const params = new URLSearchParams({
      action: "query",
      format: "json",
      formatversion: "2",
      generator: "search",
      gsrsearch: query,
      gsrlimit: String(limit),
      prop: "extracts|info|revisions",
      inprop: "url",
      rvprop: "timestamp",
      exintro: "1",
      explaintext: "1",
      exlimit: "max",
    });
    const data = await getJson<{
      query?: { pages?: { title: string; index?: number; fullurl?: string; extract?: string; revisions?: { timestamp?: string }[] }[] };
    }>(this.label, `${this.baseURL}/w/api.php?${params}`, { headers: { "user-agent": "research-reader/1.0" } }, signal);
    return (data.query?.pages ?? [])
      .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
      .filter((p) => p.fullurl && p.extract)
      .map((p) => ({
        url: p.fullurl!,
        title: `${p.title} (Wikipedia)`,
        snippet: p.extract!,
        content: p.extract!,
        publishedAt: isoDate(p.revisions?.[0]?.timestamp),
      }));
  }
}
