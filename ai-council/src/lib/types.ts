/** Shared domain types. Safe to import from both server and client code. */

export const CATEGORIES = [
  "entrepreneurship",
  "business_strategy",
  "software_engineering",
  "ai_technology",
  "career",
  "marketing",
  "product_management",
  "finance",
  "sales",
  "incident",
  "research",
  "general",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<Category, string> = {
  entrepreneurship: "Startup or new venture",
  business_strategy: "Business strategy",
  software_engineering: "Software and architecture",
  ai_technology: "AI and technology",
  career: "Career",
  marketing: "Marketing and audience",
  product_management: "Product",
  finance: "Money and budgeting",
  sales: "Sales and customers",
  incident: "Incident or outage",
  research: "Research",
  general: "Something else",
};

export const DOMAINS = [
  "strategy",
  "finance",
  "technology",
  "market",
  "marketing",
  "risk",
  "legal",
  "customer",
  "execution",
  "innovation",
  "people",
  "critique",
] as const;
export type Domain = (typeof DOMAINS)[number];

export const VOTES = [
  "APPROVE",
  "APPROVE_WITH_CONDITIONS",
  "REJECT",
  "NEED_MORE_INFORMATION",
] as const;
export type Vote = (typeof VOTES)[number];

export const VOTE_LABELS: Record<Vote, string> = {
  APPROVE: "Approve",
  APPROVE_WITH_CONDITIONS: "Approve, with conditions",
  REJECT: "Reject",
  NEED_MORE_INFORMATION: "Need more information",
};
export const VOTE_SHORT: Record<Vote, string> = {
  APPROVE: "Yes",
  APPROVE_WITH_CONDITIONS: "Yes, if",
  REJECT: "No",
  NEED_MORE_INFORMATION: "Need info",
};

export const OUTCOMES = [
  "PROCEED",
  "PROCEED_WITH_CONDITIONS",
  "DO_NOT_PROCEED",
  "NEED_MORE_INFORMATION",
] as const;
export type Outcome = (typeof OUTCOMES)[number];

export const OUTCOME_LABELS: Record<Outcome, string> = {
  PROCEED: "Go",
  PROCEED_WITH_CONDITIONS: "Go, with conditions",
  DO_NOT_PROCEED: "Don't go",
  NEED_MORE_INFORMATION: "Need more information",
};

export type EvidenceType =
  | "verified_fact"
  | "interpretation"
  | "estimate"
  | "unverified_assumption";

export const EVIDENCE_LABELS: Record<EvidenceType, string> = {
  verified_fact: "Sourced fact",
  interpretation: "Interpretation",
  estimate: "Estimate",
  unverified_assumption: "Unverified assumption",
};

/** The council's fixed sequence. `stage` on every event is one of these. */
export const STAGES = [
  "brief",
  "research",
  "independent_analysis",
  "fault_lines",
  "debate",
  "right_of_reply",
  "alternatives",
  "ballot",
  "verdict",
] as const;
export type Stage = (typeof STAGES)[number];

export const SESSION_STATUSES = [
  "draft",
  "needs_input",
  "council_ready",
  "running",
  "interrupted",
  "failed",
  "completed",
] as const;
export type SessionStatus = (typeof SESSION_STATUSES)[number];

export interface Intake {
  problem: string;
  objective?: string;
  category?: Category | "auto";
  budget?: string;
  timeline?: string;
  location?: string;
  resources?: string;
  constraints?: string;
  desiredOutcome?: string;
  /** Pasted or uploaded reference text. Always treated as untrusted content. */
  attachments?: { name: string; text: string }[];
  /** Answers to the Chairman's follow-up questions. */
  answers?: { question: string; answer: string }[];
}

export interface Criterion {
  id: string;
  label: string;
  /** What a 10 means. Every criterion is scored so that higher is better. */
  guide: string;
  weight: number;
}

export type ProviderId = "anthropic" | "openrouter" | "compatible" | "demo";
export type Effort = "low" | "medium" | "high" | "xhigh" | "max";
export type ResearchProviderId = "none" | "tavily" | "brave" | "searxng" | "wikipedia";

export interface ModelChoice {
  provider: ProviderId;
  model: string;
}

export interface SessionConfig {
  provider: ProviderId;
  model: string;
  effort: Effort;
  /** Total rounds including round 1 (openings). Minimum 2. */
  maxDebateRounds: number;
  criteria: Criterion[];
  agentModels: Record<string, ModelChoice>;
  /** Members fixed in advance by a template. Null lets the selection engine choose. */
  presetCouncil: string[] | null;
  research: {
    provider: ResearchProviderId;
    maxQueries: number;
    maxSources: number;
    followUps: boolean;
  };
  limits: {
    maxTotalTokens: number;
    maxCostUsd: number | null;
    maxCalls: number;
    maxOutputTokensPerCall: number;
    callTimeoutSeconds: number;
  };
}

export interface CouncilMember {
  agentId: string;
  reason: string;
  /** "engine" when the selection engine chose the agent, "user" when added by hand. */
  addedBy: "engine" | "user";
}

/** The real person a seat is modelled on, as shown in the app. Public material only. */
export interface Person {
  knownFor: string;
  /** Only for someone who has died. */
  years?: string;
  /** The question this person tends to ask first. */
  lens: string;
  principles: string[];
  /** Word-for-word quotations, each with the page it was found on. */
  phrases: { text: string; source: string; url: string }[];
  sources: { title: string; url: string }[];
}

export interface AgentProfile {
  id: string;
  name: string;
  role: string;
  description: string;
  expertise: string[];
  personality: string;
  limitations: string[];
  custom: boolean;
  /** Null for experts the user created. */
  person: Person | null;
}

export type PublicErrorKind =
  | "missing_credentials"
  | "auth"
  | "billing"
  | "rate_limit"
  | "overloaded"
  | "timeout"
  | "network"
  | "bad_request"
  | "model_not_found"
  | "refusal"
  | "truncated"
  | "invalid_output"
  | "server"
  | "aborted"
  | "budget_exceeded"
  | "quorum_lost"
  | "internal";

export interface SessionError {
  kind: PublicErrorKind;
  message: string;
  hint: string;
  stage?: Stage;
}

export interface UsageTotals {
  calls: number;
  failedCalls: number;
  inputTokens: number;
  outputTokens: number;
  /** Sum of calls whose cost is known. */
  costUsd: number;
  /** Calls for which no price was available, so costUsd is a lower bound. */
  unpricedCalls: number;
}

export interface SourceQuality {
  score: number;
  tier: "strong" | "moderate" | "weak";
  reasons: string[];
}

export interface Source {
  ref: string;
  url: string;
  title: string;
  publisher: string;
  publishedAt: string | null;
  retrievedAt: string;
  excerpt: string;
  query: string;
  provider: ResearchProviderId | "demo";
  quality: SourceQuality;
  /** True when instruction-like text was found and neutralised. */
  flagged: boolean;
}

export interface ResearchQuery {
  query: string;
  provider: string;
  phase: "brief" | "follow_up";
  resultCount: number;
  error: string | null;
  createdAt: string;
}
