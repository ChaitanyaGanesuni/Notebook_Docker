import type { z } from "zod";
import {
  alternativesPrompt,
  analysisPrompt,
  ballotPrompt,
  briefPrompt,
  debatePrompt,
  faultLinesPrompt,
  systemPrompt,
  verdictPrompt,
} from "@/agents/prompts";
import type { AgentRegistry } from "@/agents/registry";
import { MIN_COUNCIL, selectCouncil } from "@/agents/selection";
import { CHAIRMAN_ID } from "@/agents/types";
import type { CouncilEvent, EventOf, NewEvent, SessionRecord } from "@/database/records";
import type { Repository } from "@/database/repository";
import type { CouncilMember, Source, Stage } from "@/lib/types";
import { CouncilError } from "@/providers/errors";
import { generateStructured } from "@/providers/gateway";
import type { CallLimiter } from "@/providers/limiter";
import type { LlmProvider } from "@/providers/types";
import { enforceEvidence } from "@/research/evidence";
import { gatherSources } from "@/research/service";
import type { ResearchProvider } from "@/research/types";
import { scoreOptions } from "@/scoring";
import { castVote, checkEvidence, finaliseVerdict, tallyVotes } from "@/voting";
import { BudgetTracker } from "./budget";
import {
  caseFile,
  renderBallots,
  renderFaultLines,
  renderOpenings,
  renderOptions,
  renderPending,
  renderScores,
  renderTranscript,
} from "./context";
import { DebateState, decideNextRound, MIN_ROUNDS, normaliseTurn, speakingOrder } from "./debate";
import type { LiveSession } from "./live";
import {
  alternativesSchema,
  analysisSchema,
  ballotSchema,
  briefSchema,
  debateSchema,
  faultLinesSchema,
  verdictSchema,
  type Brief,
} from "./schemas";

/** Fewer voices than this is not a council. */
const QUORUM = 2;

export interface ResolvedModel {
  provider: LlmProvider;
  limiter: CallLimiter;
  model: string;
}

export interface OrchestratorDeps {
  session: SessionRecord;
  repo: Repository;
  registry: AgentRegistry;
  live: LiveSession;
  resolveModel: (agentId: string) => Promise<ResolvedModel>;
  research: ResearchProvider | null;
  /** Open result pages for fuller excerpts. */
  readPages?: boolean;
}

/**
 * Runs one meeting. Every finished step is written to the event log before the
 * next begins, and each step first checks whether the log already has it. So a
 * meeting cut off by a crash, a lost connection or a spent budget continues
 * where it stopped and never pays twice for the same answer.
 */
export class Orchestrator {
  private events: CouncilEvent[] = [];
  private sources: Source[] = [];
  private budget!: BudgetTracker;
  private round = 0;

  constructor(private readonly deps: OrchestratorDeps) {}

  private get session() {
    return this.deps.session;
  }

  private async load(): Promise<void> {
    const { repo, session } = this.deps;
    [this.events, this.sources] = await Promise.all([repo.events(session.id), repo.sources(session.id)]);
    this.budget = new BudgetTracker(session.config.limits, await repo.usage(session.id));
    this.deps.live.update({ usage: this.budget.usage });
  }

  // Step 1 and 2: the Chairman studies the case and the engine proposes a council.

  async prepare(options: { councilSize?: number }): Promise<Brief> {
    await this.load();
    await this.enter("brief", 0);
    const answered = (this.session.intake.answers ?? []).length > 0;
    const brief = await this.ask({
      agentId: CHAIRMAN_ID,
      stage: "brief",
      schema: briefSchema,
      name: "brief",
      prompt: briefPrompt({ hasResearch: this.deps.research !== null, answered }),
      // The brief being rewritten must not anchor the new one.
      context: caseFile({ ...this.session, brief: null }, []),
    });
    if (answered) brief.missing_information = brief.missing_information.map((m) => ({ ...m, essential: false }));

    const chosen = this.session.intake.category;
    if (chosen && chosen !== "auto") brief.category = chosen;
    const { registry } = this.deps;
    const preset = registry.specialists().filter((a) => this.session.config.presetCouncil?.includes(a.id));
    const members: CouncilMember[] =
      preset.length >= MIN_COUNCIL
        ? selectCouncil({ brief, candidates: preset, size: preset.length }).members.map((m) => ({ ...m, addedBy: "user" }))
        : selectCouncil({ brief, candidates: registry.specialists(), size: options.councilSize }).members;

    await this.record({ type: "brief", stage: "brief", round: 0, agentId: CHAIRMAN_ID, payload: brief });
    await this.deps.repo.updateSession(this.session.id, { brief, council: members, title: brief.title, category: brief.category });
    return brief;
  }

  // Steps 3 to 8.

  async convene(): Promise<void> {
    await this.load();
    if (!this.session.brief) throw new CouncilError("internal", "The meeting has no brief.");
    await this.gather("brief", this.session.brief.research_queries);
    await this.openings();
    await this.followUps();
    await this.frame();
    await this.debate();
    await this.rightOfReply();
    await this.alternatives();
    await this.ballots();
    await this.verdict();
  }

  // Step 4: research. Runs before the openings so they can cite it, and again
  // afterwards for the questions the experts themselves raised.

  private async gather(phase: "brief" | "follow_up", queries: string[]): Promise<void> {
    const { research, repo } = this.deps;
    const { config } = this.session;
    if (!research || this.of("sources").some((e) => e.payload.phase === phase)) return;
    if (queries.length === 0 || this.sources.length >= config.research.maxSources) return;

    await this.enter("research", phase === "brief" ? 0 : 1);
    const limit = phase === "brief" ? config.research.maxQueries : Math.max(1, Math.floor(config.research.maxQueries / 2));
    const result = await gatherSources({
      provider: research,
      queries: queries.slice(0, limit),
      phase,
      existing: this.sources,
      maxSources: config.research.maxSources,
      signal: this.deps.live.controller.signal,
      readPages: this.deps.readPages,
    });
    await repo.addResearch(this.session.id, result.sources, result.queries);
    this.sources.push(...result.sources);
    await this.record({
      type: "sources",
      stage: "research",
      round: 0,
      agentId: null,
      payload: { phase, refs: result.sources.map((s) => s.ref), queries: result.queries },
    });
    const failed = result.queries.filter((q) => q.error);
    if (failed.length === result.queries.length && failed.length > 0) {
      await this.notice("warning", "research", `Research failed: ${failed[0].error} The council will rely on what the models already know and label it that way.`);
    }
    const flagged = result.sources.filter((s) => s.flagged);
    if (flagged.length > 0) {
      await this.notice("warning", "research", `${flagged.map((s) => s.ref).join(", ")} contained text that tried to instruct the council. It was removed.`);
    }
  }

  private async followUps(): Promise<void> {
    if (!this.session.config.research.followUps) return;
    const asked = new Set(this.of("sources").flatMap((e) => e.payload.queries.map((q) => q.query.toLowerCase())));
    // One question from each expert before a second from any of them.
    const gaps = this.analyses().map((e) => e.payload.information_gaps);
    const queries: string[] = [];
    for (let i = 0; i < 4; i++) {
      for (const list of gaps) {
        const query = list[i];
        if (query && !asked.has(query.toLowerCase())) {
          asked.add(query.toLowerCase());
          queries.push(query);
        }
      }
    }
    await this.gather("follow_up", queries);
  }

  // Step 3 and debate round 1: independent positions, given in parallel.

  private async openings(): Promise<void> {
    const done = new Set(this.analyses().map((e) => e.agentId));
    const waiting = this.session.council.map((m) => m.agentId).filter((id) => !done.has(id));
    if (waiting.length > 0 && !this.of("fault_lines").length) {
      await this.enter("independent_analysis", 1);
      const context = caseFile(this.session, this.sources);
      const hasSources = this.sources.length > 0;
      await this.together(waiting, "independent_analysis", async (agentId) => {
        const output = await this.ask({
          agentId,
          stage: "independent_analysis",
          schema: analysisSchema,
          name: "analysis",
          prompt: analysisPrompt(this.deps.registry.require(agentId), hasSources),
          context,
        });
        await this.record({
          type: "analysis",
          stage: "independent_analysis",
          round: 1,
          agentId,
          payload: { ...output, agent_id: agentId, stage: "independent_analysis" },
        });
      });
    }
    if (this.analyses().length < QUORUM) {
      throw new CouncilError("quorum_lost", `Only ${this.analyses().length} of ${this.session.council.length} experts gave a usable analysis.`);
    }
  }

  private async frame(): Promise<void> {
    if (this.of("fault_lines").length) return;
    await this.enter("fault_lines", 1);
    const output = await this.ask({
      agentId: CHAIRMAN_ID,
      stage: "fault_lines",
      schema: faultLinesSchema,
      name: "fault_lines",
      prompt: faultLinesPrompt(this.renderedOpenings()),
    });
    const members = new Set(this.memberIds());
    const keep = (ids: string[]) => ids.filter((id) => members.has(id));
    output.leading_proposal.backed_by = keep(output.leading_proposal.backed_by);
    output.fault_lines = output.fault_lines.map((l) => ({ ...l, sides: l.sides.map((s) => ({ ...s, agent_ids: keep(s.agent_ids) })) }));
    await this.record({ type: "fault_lines", stage: "fault_lines", round: 1, agentId: CHAIRMAN_ID, payload: output });
  }

  // Step 5: debate rounds, one speaker at a time so each can answer the last.

  private async debate(): Promise<void> {
    const framing = this.of("fault_lines")[0].payload;
    const order = speakingOrder(this.memberIds(), framing);

    for (let round = MIN_ROUNDS; ; round++) {
      const closed = this.of("round_closed").find((e) => e.round === round);
      if (closed) {
        if (closed.payload.continues) continue;
        return;
      }
      await this.enter("debate", round);
      for (const agentId of order) {
        if (this.of("debate_turn").some((t) => t.stage === "debate" && t.round === round && t.agentId === agentId)) continue;
        await this.guarded(agentId, "debate", () => this.debateTurn(agentId, "debate", round));
      }
      const turns = this.of("debate_turn");
      if (!turns.some((t) => t.stage === "debate" && t.round === round)) {
        throw new CouncilError("quorum_lost", "No expert could take part in the debate.");
      }
      const state = new DebateState(turns);
      const decision = decideNextRound({
        round,
        maxRounds: this.session.config.maxDebateRounds,
        state,
        turns,
        budgetTight: this.budget.tight,
      });
      await this.record({
        type: "round_closed",
        stage: "debate",
        round,
        agentId: null,
        payload: { ...decision, openObjections: state.open.length },
      });
      if (!decision.continues) return;
    }
  }

  private async debateTurn(agentId: string, stage: "debate" | "right_of_reply", round: number): Promise<void> {
    const { registry } = this.deps;
    const turns = this.of("debate_turn");
    const state = new DebateState(turns);
    const members = this.memberIds().map((id) => registry.require(id));
    const output = await this.ask({
      agentId,
      stage,
      round,
      schema: debateSchema,
      name: "debate_turn",
      prompt: debatePrompt({
        agent: registry.require(agentId),
        round,
        openings: this.renderedOpenings(),
        faultLines: renderFaultLines(this.of("fault_lines")[0].payload),
        transcript: renderTranscript(turns, registry),
        pending: renderPending(state, agentId, registry),
        others: members.filter((m) => m.id !== agentId).map((m) => `- ${m.id}: ${m.name}, ${m.role}`).join("\n"),
        finalReply: stage === "right_of_reply",
      }),
    });
    await this.record({
      type: "debate_turn",
      stage,
      round,
      agentId,
      payload: normaliseTurn(output, { agentId, state, members, allowObjections: stage === "debate" }),
    });
  }

  /** Nobody is judged on an objection they had no chance to answer. */
  private async rightOfReply(): Promise<void> {
    if (this.of("alternatives").length) return;
    const lastRound = Math.max(...this.of("debate_turn").map((t) => t.round));
    const replied = new Set(this.of("debate_turn").filter((t) => t.stage === "right_of_reply").map((t) => t.agentId));
    const state = new DebateState(this.of("debate_turn"));
    const waiting = this.memberIds().filter((id) => state.openFor(id).length > 0 && !replied.has(id));
    if (waiting.length === 0) return;
    await this.enter("right_of_reply", lastRound);
    await this.together(waiting, "right_of_reply", (agentId) => this.debateTurn(agentId, "right_of_reply", lastRound));
  }

  // Step 6: the options, then step 7: secret ballots that score and vote.

  private async alternatives(): Promise<void> {
    if (this.of("alternatives").length) return;
    await this.enter("alternatives", this.round);
    const output = await this.ask({
      agentId: CHAIRMAN_ID,
      stage: "alternatives",
      schema: alternativesSchema,
      name: "alternatives",
      prompt: alternativesPrompt(this.renderedOpenings(), this.transcript(), Boolean(this.session.intake.budget?.trim())),
    });
    const seen = new Set<string>();
    output.options = output.options.filter((o) => !seen.has(o.id) && seen.add(o.id));
    if (!seen.has(output.motion.option_id)) output.motion.option_id = output.options[0].id;
    await this.record({ type: "alternatives", stage: "alternatives", round: this.round, agentId: CHAIRMAN_ID, payload: output });
  }

  private async ballots(): Promise<void> {
    const done = new Set(this.of("ballot").map((e) => e.agentId));
    const waiting = this.memberIds().filter((id) => !done.has(id));
    if (waiting.length > 0) {
      await this.enter("ballot", this.round);
      const alternatives = this.of("alternatives")[0].payload;
      const optionIds = alternatives.options.map((o) => o.id);
      await this.together(waiting, "ballot", async (agentId) => {
        const agent = this.deps.registry.require(agentId);
        const ballot = await this.ask({
          agentId,
          stage: "ballot",
          schema: ballotSchema,
          name: "ballot",
          prompt: ballotPrompt({
            agent,
            openings: this.renderedOpenings(),
            transcript: this.transcript(),
            options: renderOptions(alternatives),
            motion: alternatives.motion.text,
            criteria: this.session.config.criteria,
          }),
        });
        await this.record({
          type: "ballot",
          stage: "ballot",
          round: this.round,
          agentId,
          payload: { ballot, cast: castVote(agentId, ballot, optionIds, agent.roleDisclosure) },
        });
      });
    }
    if (this.of("ballot").length < QUORUM) {
      throw new CouncilError("quorum_lost", `Only ${this.of("ballot").length} of ${this.memberIds().length} experts cast a valid ballot.`);
    }
  }

  private async verdict(): Promise<void> {
    if (this.of("verdict").length) return;
    await this.enter("verdict", this.round);
    const { registry, repo } = this.deps;
    const alternatives = this.of("alternatives")[0].payload;
    const ballots = this.of("ballot");
    const voted = new Set(ballots.map((b) => b.agentId));
    const absent = this.session.council
      .filter((m) => !voted.has(m.agentId))
      .map((m) => ({ agentId: m.agentId, reason: "Could not complete the meeting because its model failed." }));

    const tally = tallyVotes(ballots.map((b) => b.payload.cast), absent);
    const scoreboard = scoreOptions(
      alternatives.options,
      ballots.map((b) => ({ agentId: b.agentId!, ballot: b.payload.ballot })),
      this.session.config.criteria,
    );
    const evidence = checkEvidence(tally);
    const highStakes = this.session.brief?.stakes === "high";

    const output = await this.ask({
      agentId: CHAIRMAN_ID,
      stage: "verdict",
      schema: verdictSchema,
      name: "verdict",
      prompt: verdictPrompt({
        openings: this.renderedOpenings(),
        transcript: this.transcript(),
        options: renderOptions(alternatives),
        motion: alternatives.motion.text,
        ballots: renderBallots(tally.votes, tally, registry),
        scores: renderScores(scoreboard),
        evidenceWarning: evidence.sufficient ? null : evidence.reasons.join(" "),
        highStakes,
        hasSources: this.sources.length > 0,
      }),
    });
    const verdict = finaliseVerdict(output, tally, { optionIds: alternatives.options.map((o) => o.id), highStakes });
    // The session row comes first: once the event is out, everything reading it finds the verdict.
    await repo.updateSession(this.session.id, { verdict });
    await this.record({ type: "verdict", stage: "verdict", round: this.round, agentId: CHAIRMAN_ID, payload: { verdict, scoreboard, tally } });
  }

  // Shared machinery

  private of<T extends CouncilEvent["type"]>(type: T): EventOf<T>[] {
    return this.events.filter((e): e is EventOf<T> => e.type === type);
  }

  private analyses(): EventOf<"analysis">[] {
    // Seat order, so prompts do not depend on which model answered fastest.
    const seat = new Map(this.session.council.map((m, i) => [m.agentId, i]));
    return this.of("analysis").sort((a, b) => (seat.get(a.agentId!) ?? 0) - (seat.get(b.agentId!) ?? 0));
  }

  /** Members who gave an analysis. Only they debate and vote. */
  private memberIds(): string[] {
    return this.analyses().map((e) => e.agentId!);
  }

  private renderedOpenings(): string {
    return renderOpenings(this.analyses(), this.deps.registry);
  }

  private transcript(): string {
    return renderTranscript(this.of("debate_turn"), this.deps.registry);
  }

  private async enter(stage: Stage, round: number): Promise<void> {
    this.round = round;
    await this.deps.repo.updateSession(this.session.id, { stage });
    this.deps.live.update({ stage, round });
  }

  private async record(event: NewEvent): Promise<void> {
    const saved = await this.deps.repo.appendEvent(this.session.id, event);
    this.events.push(saved);
    this.deps.live.event(saved);
  }

  private notice(level: "info" | "warning", stage: Stage, message: string, agentId: string | null = null): Promise<void> {
    return this.record({ type: "notice", stage, round: this.round, agentId, payload: { level, message } });
  }

  /** One agent's question to its model, streamed to the room and checked for honest sourcing. */
  private async ask<T extends { statement: string }>(input: {
    agentId: string;
    stage: Stage;
    round?: number;
    schema: z.ZodType<T>;
    name: string;
    prompt: string;
    context?: string;
  }): Promise<T> {
    const { live, registry, repo } = this.deps;
    const { config } = this.session;
    const round = input.round ?? this.round;
    const key = `${input.stage}:${round}:${input.agentId}`;
    const { provider, limiter, model } = await this.deps.resolveModel(input.agentId);

    live.start({ key, agentId: input.agentId, stage: input.stage, round });
    try {
      const raw = await generateStructured({
        provider,
        limiter,
        model,
        effort: config.effort,
        system: systemPrompt(registry.require(input.agentId)),
        context: input.context ?? caseFile(this.session, this.sources),
        prompt: input.prompt,
        schema: input.schema,
        schemaName: input.name,
        maxOutputTokens: config.limits.maxOutputTokensPerCall,
        timeoutMs: config.limits.callTimeoutSeconds * 1000,
        signal: live.controller.signal,
        meta: { sessionId: this.session.id, agentId: input.agentId, stage: input.stage, round },
        authorize: () => this.budget.authorize(),
        onRecord: async (record) => {
          await repo.recordCall(record);
          this.budget.add(record);
          live.update({ usage: this.budget.usage });
        },
        onStatement: (delta) => live.delta(key, delta),
        onRestart: () => live.reset(key),
        onRetry: ({ reason, waitMs }) => {
          const wait = waitMs >= 1000 ? ` Trying again in ${Math.round(waitMs / 1000)} seconds.` : "";
          void this.notice("info", input.stage, `${reason}${wait}`, input.agentId).catch(() => undefined);
        },
      });
      const { output, audit } = enforceEvidence(raw, this.sources);
      const fixes = [
        audit.downgraded && `${audit.downgraded} claimed ${audit.downgraded === 1 ? "fact" : "facts"} had no source and ${audit.downgraded === 1 ? "is" : "are"} now marked unverified`,
        audit.unknownCitations && `${audit.unknownCitations} ${audit.unknownCitations === 1 ? "citation" : "citations"} pointed to sources that do not exist and ${audit.unknownCitations === 1 ? "was" : "were"} removed`,
        audit.removedLinks && `${audit.removedLinks} ${audit.removedLinks === 1 ? "link" : "links"} nobody retrieved ${audit.removedLinks === 1 ? "was" : "were"} removed`,
      ].filter(Boolean);
      if (fixes.length > 0) {
        await this.record({
          type: "notice",
          stage: input.stage,
          round,
          agentId: input.agentId,
          payload: { level: "warning", message: `Evidence check: ${fixes.join("; ")}.`, audit },
        });
      }
      return output;
    } finally {
      live.end(key);
    }
  }

  /** Runs one agent's step. A failure of its own is recorded and the meeting goes on without it. */
  private async guarded(agentId: string, stage: Stage, work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch (error) {
      if (!(error instanceof CouncilError) || error.fatal) throw error;
      await this.record({ type: "agent_failed", stage, round: this.round, agentId, payload: { kind: error.kind, message: error.message } });
    }
  }

  /** Runs a step for several agents at once. An error nobody can recover from stops them all. */
  private async together(agentIds: string[], stage: Stage, work: (agentId: string) => Promise<void>): Promise<void> {
    const fatal: unknown[] = [];
    await Promise.all(
      agentIds.map((agentId) =>
        this.guarded(agentId, stage, () => work(agentId)).catch((error) => {
          fatal.push(error);
          this.deps.live.controller.abort();
        }),
      ),
    );
    if (fatal.length > 0) {
      // Siblings fail with "aborted" because of the first real error. Report the real one.
      throw fatal.find((e) => !(e instanceof CouncilError && e.kind === "aborted")) ?? fatal[0];
    }
  }
}
