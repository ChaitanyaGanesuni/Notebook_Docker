import type { FaultInjector } from '../chaos/faultInjector.js';
import type { FaultKind, ToolCallRecord } from '../types.js';

export interface AgentReply {
  content: string;
  /** Tool activity the adapter could observe during this turn. */
  toolCalls: ToolCallRecord[];
}

export interface TurnContext {
  turn: number;
  signal: AbortSignal;
}

export interface AgentSession {
  send(message: string, context: TurnContext): Promise<AgentReply>;
}

export type FaultSupport = { supported: true } | { supported: false; reason: string };

/**
 * Connects the simulation loop to an agent. `send` should throw when the agent fails to reply:
 * the loop records that as an agent failure rather than a crash.
 */
export interface AgentAdapter {
  /** Shown in reports, so it must never contain credentials. */
  readonly label: string;
  /** Whether a fault can really be delivered. Unsupported faults are skipped, never faked. */
  supports(fault: FaultKind): FaultSupport;
  createSession(faults: FaultInjector, sessionId: string): AgentSession;
}
