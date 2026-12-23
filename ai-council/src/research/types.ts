import type { ResearchProviderId } from "@/lib/types";

export interface SearchHit {
  url: string;
  title: string;
  snippet: string;
  /** Fuller page text when the provider returns it. */
  content: string | null;
  publishedAt: string | null;
}

export interface ResearchProvider {
  readonly id: Exclude<ResearchProviderId, "none">;
  readonly label: string;
  search(query: string, options: { limit: number; signal: AbortSignal }): Promise<SearchHit[]>;
}
