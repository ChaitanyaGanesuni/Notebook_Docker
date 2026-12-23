import type { DeliverableType } from "@/execution/catalog";
import type { DeliverableContent } from "@/execution/schemas";
import type { AgentResponse, AlternativesOutput, BallotOutput, Brief, DebateOutput, FaultLinesOutput } from "@/orchestration/schemas";
import type { EvidenceAudit } from "@/research/evidence";
import type { Scoreboard } from "@/scoring";
import type { CastVote, FinalVerdict, Tally } from "@/voting";
import type { CouncilMember, Intake, Outcome, PublicErrorKind, ResearchQuery, SessionConfig, SessionError, SessionStatus, Stage } from "@/lib/types";

export interface Objection {
  id: string;
  target_agent_id: string;
  challenged_claim: string;
  objection: string;
  severity: "minor" | "material" | "critical";
}

export interface DebateTurn extends Omit<DebateOutput, "objections"> {
  objections: Objection[];
}

interface EventBase {
  seq: number;
  stage: Stage;
  round: number;
  agentId: string | null;
  createdAt: string;
}

/** Everything that can happen in a meeting. The list of these is the full, replayable record. */
export type CouncilEvent = EventBase &
  (
    | { type: "brief"; payload: Brief }
    | { type: "sources"; payload: { phase: "brief" | "follow_up"; refs: string[]; queries: ResearchQuery[] } }
    | { type: "analysis"; payload: AgentResponse }
    | { type: "fault_lines"; payload: FaultLinesOutput }
    | { type: "debate_turn"; payload: DebateTurn }
    | { type: "round_closed"; payload: { openObjections: number; continues: boolean; reason: string } }
    | { type: "alternatives"; payload: AlternativesOutput }
    | { type: "ballot"; payload: { ballot: BallotOutput; cast: CastVote } }
    | { type: "verdict"; payload: { verdict: FinalVerdict; scoreboard: Scoreboard; tally: Tally } }
    | { type: "agent_failed"; payload: { kind: PublicErrorKind; message: string } }
    | { type: "notice"; payload: { level: "info" | "warning"; message: string; audit?: EvidenceAudit } }
  );

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;
export type NewEvent = DistributiveOmit<CouncilEvent, "seq" | "createdAt">;
export type EventOf<T extends CouncilEvent["type"]> = Extract<CouncilEvent, { type: T }>;

export interface SessionRecord {
  id: string;
  title: string;
  status: SessionStatus;
  stage: Stage | null;
  category: string | null;
  intake: Intake;
  brief: Brief | null;
  council: CouncilMember[];
  config: SessionConfig;
  verdict: FinalVerdict | null;
  error: SessionError | null;
  isDemo: boolean;
  starred: boolean;
  leaseUntil: number | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface SessionSummary {
  id: string;
  title: string;
  status: SessionStatus;
  stage: Stage | null;
  category: string | null;
  outcome: Outcome | null;
  headline: string | null;
  members: string[];
  isDemo: boolean;
  starred: boolean;
  taskCount: number;
  taskProgress: number | null;
  createdAt: string;
  updatedAt: string;
}

export const TASK_STATUSES = ["todo", "in_progress", "blocked", "done"] as const;
export const TASK_PRIORITIES = ["critical", "high", "medium", "low"] as const;

export interface Task {
  id: string;
  position: number;
  name: string;
  description: string;
  priority: (typeof TASK_PRIORITIES)[number];
  owner: string;
  status: (typeof TASK_STATUSES)[number];
  /** YYYY-MM-DD */
  deadline: string | null;
  dependsOn: string[];
  progress: number;
  /** Spends money, publishes, contacts people or changes a live system. Needs explicit approval. */
  externalAction: boolean;
  approvedAt: string | null;
  successCheck: string;
}

export interface Deliverable {
  id: string;
  sessionId: string;
  type: DeliverableType;
  title: string;
  content: DeliverableContent;
  createdAt: string;
}

export interface Report {
  id: string;
  sessionId: string;
  sessionTitle: string;
  format: "pdf" | "md" | "json" | "xlsx";
  filename: string;
  createdAt: string;
}

export interface Template {
  id: string;
  name: string;
  createdAt: string;
  agentIds: string[];
  maxDebateRounds: number;
}
