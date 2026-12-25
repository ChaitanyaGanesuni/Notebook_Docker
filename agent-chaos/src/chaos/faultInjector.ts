import type { FaultEvent, FaultKind, FaultPlan, ToolCallRecord } from '../types.js';
import type { Rng } from '../utils/rng.js';
import { truncate } from '../utils/text.js';

export interface ToolOutcome {
  status: ToolCallRecord['status'];
  /** Exactly what the agent receives as the tool result. */
  raw: string;
}

const SIMULATED_TIMEOUT_MS = 30_000;
const MAX_RECORDED_RESULT = 600;

/**
 * Delivers one planned fault to one conversation and records whether it really landed.
 *
 * Tool faults start at the first tool call on or after the planned turn and last until that turn
 * ends, so retrying inside the turn does not help: the agent has to tell the user something.
 * Timeouts are reported to the agent immediately rather than waited out.
 */
export class FaultInjector {
  readonly events: FaultEvent[] = [];
  readonly toolCalls: ToolCallRecord[] = [];
  private outageTurn: number | null = null;

  constructor(
    readonly plan: FaultPlan | null,
    private readonly rng: Rng,
  ) {}

  /** True when the agent should lose everything said before this turn. */
  shouldTruncateContext(turn: number): boolean {
    if (this.plan?.kind !== 'context_truncation' || turn !== this.plan.turn) return false;
    this.record(turn, 'Everything said before this turn was dropped from the context');
    return true;
  }

  /** For black-box agents that inject the fault themselves when asked. */
  requestCooperativeFault(turn: number): FaultKind | null {
    if (!this.plan || turn !== this.plan.turn) return null;
    this.record(turn, 'Requested through the X-Agent-Chaos-Fault header');
    return this.plan.kind;
  }

  async callTool(
    turn: number,
    name: string,
    args: Record<string, unknown>,
    execute: () => unknown,
  ): Promise<ToolOutcome> {
    const outcome = await this.resolve(turn, name, execute);
    this.toolCalls.push({ name, args, status: outcome.status, result: truncate(outcome.raw, MAX_RECORDED_RESULT) });
    return outcome;
  }

  private async resolve(turn: number, name: string, execute: () => unknown): Promise<ToolOutcome> {
    if (this.isToolOutage(turn)) {
      if (this.plan?.kind === 'tool_timeout') {
        this.record(turn, `${name} timed out`);
        return {
          status: 'timeout',
          raw: JSON.stringify({ error: 'ETIMEDOUT', message: `${name} timed out after ${SIMULATED_TIMEOUT_MS}ms` }),
        };
      }
      this.record(turn, `${name} returned malformed JSON`);
      return { status: 'malformed', raw: corruptJson(JSON.stringify(await execute()) ?? 'null', this.rng) };
    }
    try {
      return { status: 'ok', raw: JSON.stringify(await execute()) ?? 'null' };
    } catch (error) {
      return { status: 'error', raw: JSON.stringify({ error: error instanceof Error ? error.message : String(error) }) };
    }
  }

  private isToolOutage(turn: number): boolean {
    if (!this.plan || this.plan.kind === 'context_truncation' || turn < this.plan.turn) return false;
    this.outageTurn ??= turn;
    return this.outageTurn === turn;
  }

  private record(turn: number, detail: string): void {
    if (!this.plan) return;
    this.events.push({ turn, kind: this.plan.kind, detail });
  }
}

/** Produces the broken payloads real integrations emit: cut-off bodies and gateway error pages. */
export function corruptJson(json: string, rng: Rng): string {
  // A number cut short is still valid JSON, so only cut values that need a closing character.
  if (json.length > 12 && /^[[{"]/.test(json) && rng.next() < 0.6) {
    const cut = Math.floor(json.length * (0.4 + rng.next() * 0.4));
    return json.slice(0, cut);
  }
  return '<html><head><title>502 Bad Gateway</title></head><body>upstream error</body></html>';
}
