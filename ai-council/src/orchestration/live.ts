import type { CouncilEvent } from "@/database/records";
import type { SessionError, SessionStatus, Stage, UsageTotals } from "@/lib/types";

export interface LiveState {
  status: SessionStatus;
  stage: Stage | null;
  round: number;
  usage: UsageTotals | null;
  error: SessionError | null;
}

export interface LiveTurn {
  key: string;
  agentId: string;
  stage: Stage;
  round: number;
  /** Words received so far. */
  text: string;
  startedAt: number;
}

/** What the browser receives. Every message reflects something that really happened on the server. */
export type LiveMessage =
  | { t: "state"; state: LiveState }
  | { t: "event"; event: CouncilEvent }
  | { t: "start"; turn: LiveTurn }
  | { t: "delta"; key: string; text: string }
  | { t: "reset"; key: string }
  | { t: "end"; key: string };

const FLUSH_MS = 100;

/** One running meeting in this process: fans out live words and remembers partial turns for late joiners. */
export class LiveSession {
  readonly controller = new AbortController();
  readonly turns = new Map<string, LiveTurn>();
  state: LiveState = { status: "running", stage: null, round: 0, usage: null, error: null };

  private readonly listeners = new Set<(message: LiveMessage) => void>();
  private readonly pending = new Map<string, string>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Joins the broadcast. The snapshot and the first message line up exactly:
   * waiting words are sent out first, so none is missed or delivered twice.
   */
  subscribe(listener: (message: LiveMessage) => void): { state: LiveState; turns: LiveTurn[]; leave: () => void } {
    this.flush();
    this.listeners.add(listener);
    return {
      state: this.state,
      turns: [...this.turns.values()].map((t) => ({ ...t })),
      leave: () => void this.listeners.delete(listener),
    };
  }

  private send(message: LiveMessage): void {
    for (const listener of this.listeners) listener(message);
  }

  update(patch: Partial<LiveState>): void {
    this.state = { ...this.state, ...patch };
    this.send({ t: "state", state: this.state });
  }

  event(event: CouncilEvent): void {
    this.flush();
    this.send({ t: "event", event });
  }

  start(turn: Omit<LiveTurn, "text" | "startedAt">): void {
    const live = { ...turn, text: "", startedAt: Date.now() };
    this.turns.set(turn.key, live);
    this.send({ t: "start", turn: { ...live } });
  }

  /** Words are grouped into small batches to save data on mobile connections. */
  delta(key: string, text: string): void {
    const turn = this.turns.get(key);
    if (!turn) return;
    turn.text += text;
    this.pending.set(key, (this.pending.get(key) ?? "") + text);
    this.timer ??= setTimeout(() => this.flush(), FLUSH_MS);
  }

  reset(key: string): void {
    const turn = this.turns.get(key);
    if (!turn) return;
    turn.text = "";
    this.pending.delete(key);
    this.send({ t: "reset", key });
  }

  end(key: string): void {
    this.flush();
    if (this.turns.delete(key)) this.send({ t: "end", key });
  }

  private flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const [key, text] of this.pending) this.send({ t: "delta", key, text });
    this.pending.clear();
  }
}

const shared = globalThis as unknown as { __councilLive?: Map<string, LiveSession> };
export const liveSessions = (shared.__councilLive ??= new Map<string, LiveSession>());
