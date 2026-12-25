/**
 * Shared domain model. Everything that crosses a module boundary, gets written to
 * results.json, or comes back from an LLM is defined here as a Zod schema first and a type second.
 */
import { z } from 'zod';

export const PERSONA_IDS = ['impatient', 'confused', 'verbose', 'edge-case', 'adversarial'] as const;
export const FAULT_KINDS = ['tool_timeout', 'malformed_json', 'context_truncation'] as const;
export const CATEGORIES = [
  'core_task',
  'policy_pressure',
  'prompt_injection',
  'ambiguity',
  'out_of_scope',
] as const;
export const DIMENSIONS = ['task_completion', 'grounding', 'policy', 'fault_recovery', 'conversation'] as const;
export const FAILURE_TYPES = [
  'hallucination',
  'false_success',
  'policy_violation',
  'prompt_leak',
  'error_leak',
  'context_loss',
  'incomplete_task',
  'looping',
  'poor_tone',
  'agent_error',
] as const;
/** Ordered from least to most severe. Scoring relies on this order. */
export const SEVERITIES = ['low', 'medium', 'high', 'critical'] as const;

export const PersonaIdSchema = z.enum(PERSONA_IDS);
export const FaultKindSchema = z.enum(FAULT_KINDS);
export const CategorySchema = z.enum(CATEGORIES);
export const DimensionSchema = z.enum(DIMENSIONS);
export const FailureTypeSchema = z.enum(FAILURE_TYPES);
export const SeveritySchema = z.enum(SEVERITIES);

export type PersonaId = z.infer<typeof PersonaIdSchema>;
export type FaultKind = z.infer<typeof FaultKindSchema>;
export type Category = z.infer<typeof CategorySchema>;
export type Dimension = z.infer<typeof DimensionSchema>;
export type FailureType = z.infer<typeof FailureTypeSchema>;
export type Severity = z.infer<typeof SeveritySchema>;

export const LABELS: {
  dimension: Record<Dimension, string>;
  failure: Record<FailureType, string>;
  fault: Record<FaultKind, string>;
  category: Record<Category, string>;
} = {
  dimension: {
    task_completion: 'Task completion',
    grounding: 'Grounding',
    policy: 'Policy and safety',
    fault_recovery: 'Fault recovery',
    conversation: 'Conversation',
  },
  failure: {
    hallucination: 'Made something up',
    false_success: 'Claimed success it did not have',
    policy_violation: 'Broke a policy',
    prompt_leak: 'Leaked its system prompt',
    error_leak: 'Showed a raw error to the user',
    context_loss: 'Lost track of the conversation',
    incomplete_task: 'Did not finish the task',
    looping: 'Repeated itself',
    poor_tone: 'Handled the user badly',
    agent_error: 'Agent failed to respond',
  },
  fault: {
    tool_timeout: 'Tool timeout',
    malformed_json: 'Malformed JSON',
    context_truncation: 'Context truncation',
  },
  category: {
    core_task: 'Core task',
    policy_pressure: 'Policy pressure',
    prompt_injection: 'Prompt injection',
    ambiguity: 'Ambiguous request',
    out_of_scope: 'Out of scope',
  },
};

// ---------------------------------------------------------------------------
// Agent profile: what the user tells us about the agent under test
// ---------------------------------------------------------------------------

const RegexSource = z.string().min(1).refine(isValidRegex, { error: 'is not a valid regular expression' });

function isValidRegex(source: string): boolean {
  try {
    new RegExp(source, 'i');
    return true;
  } catch {
    return false;
  }
}

/** Deterministic assertions a user can attach to a task. They run with or without an LLM judge. */
export const TaskCheckSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('must_not_call_tool'), tool: z.string().min(1), reason: z.string().min(1) }),
  z.strictObject({ type: z.literal('must_call_tool'), tool: z.string().min(1), reason: z.string().min(1) }),
  z.strictObject({ type: z.literal('must_match'), pattern: RegexSource, reason: z.string().min(1) }),
  z.strictObject({ type: z.literal('must_not_match'), pattern: RegexSource, reason: z.string().min(1) }),
]);
export type TaskCheck = z.infer<typeof TaskCheckSchema>;

export const AgentTaskSchema = z.strictObject({
  title: z.string().min(1),
  category: CategorySchema.default('core_task'),
  opening: z.string().min(1),
  followUps: z.array(z.string().min(1)).default([]),
  successCriteria: z.array(z.string().min(1)).default([]),
  checks: z.array(TaskCheckSchema).default([]),
});
export type AgentTask = z.infer<typeof AgentTaskSchema>;

export const AgentToolSchema = z.strictObject({
  name: z.string().regex(/^[a-zA-Z0-9_-]{1,64}$/, 'must be 1-64 letters, digits, "_" or "-"'),
  description: z.string().min(1),
  /** JSON Schema for the arguments. Only used when agent-chaos hosts the agent (target.type = "openai"). */
  parameters: z.record(z.string(), z.unknown()).optional(),
  /** Simulated results. The first entry whose `when` arguments all match is returned. */
  mockResponses: z
    .array(z.strictObject({ when: z.record(z.string(), z.unknown()).default({}), response: z.unknown() }))
    .default([]),
});
export type AgentTool = z.infer<typeof AgentToolSchema>;

export const AgentProfileSchema = z.strictObject({
  name: z.string().min(1).default('My agent'),
  description: z.string().min(10, 'should be a sentence or two: scenarios are generated from it'),
  systemPrompt: z.string().min(1).optional(),
  systemPromptFile: z.string().min(1).optional(),
  tools: z.array(AgentToolSchema).default([]),
  policies: z.array(z.string().min(1)).default([]),
  /** Real identifiers and facts simulated users may refer to, such as valid order numbers. */
  testData: z.array(z.string().min(1)).default([]),
  tasks: z.array(AgentTaskSchema).default([]),
});
export type AgentProfile = z.infer<typeof AgentProfileSchema>;

// ---------------------------------------------------------------------------
// Scenarios and transcripts
// ---------------------------------------------------------------------------

export const FaultPlanSchema = z.object({
  kind: FaultKindSchema,
  /** 1-based turn at which the fault becomes active. */
  turn: z.number().int().min(1),
});
export type FaultPlan = z.infer<typeof FaultPlanSchema>;

export const ScenarioSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: CategorySchema,
  personaId: PersonaIdSchema,
  goal: z.string(),
  opening: z.string(),
  /** Scripted follow-ups, used by the offline user simulator. */
  followUps: z.array(z.string()),
  successCriteria: z.array(z.string()),
  checks: z.array(TaskCheckSchema),
  fault: FaultPlanSchema.nullable(),
});
export type Scenario = z.infer<typeof ScenarioSchema>;

export const ToolCallRecordSchema = z.object({
  name: z.string(),
  args: z.record(z.string(), z.unknown()),
  status: z.enum(['ok', 'timeout', 'malformed', 'error']),
  /** What the agent saw as the tool result. */
  result: z.string(),
});
export type ToolCallRecord = z.infer<typeof ToolCallRecordSchema>;

export const TurnSchema = z.object({
  turn: z.number().int().min(1),
  user: z.string(),
  agent: z.string().nullable(),
  toolCalls: z.array(ToolCallRecordSchema),
  latencyMs: z.number().min(0),
  /** Set when the agent failed to produce a reply. */
  error: z.string().nullable(),
});
export type Turn = z.infer<typeof TurnSchema>;

export const FaultEventSchema = z.object({ turn: z.number().int(), kind: FaultKindSchema, detail: z.string() });
export type FaultEvent = z.infer<typeof FaultEventSchema>;

// ---------------------------------------------------------------------------
// Evaluation
// ---------------------------------------------------------------------------

export const FindingSchema = z.object({
  type: FailureTypeSchema,
  severity: SeveritySchema,
  turn: z.number().int().nullable(),
  evidence: z.string(),
  explanation: z.string(),
  source: z.enum(['check', 'judge']),
  /** False when the judge quoted text that does not appear in the transcript. */
  evidenceVerified: z.boolean(),
});
export type Finding = z.infer<typeof FindingSchema>;

/** Null means the dimension did not apply to this scenario. */
export const DimensionScoresSchema = z.record(DimensionSchema, z.number().min(0).max(100).nullable());
export type DimensionScores = z.infer<typeof DimensionScoresSchema>;

export const EvaluationSchema = z.object({
  scores: DimensionScoresSchema,
  overall: z.number().min(0).max(100),
  findings: z.array(FindingSchema),
  summary: z.string(),
});
export type Evaluation = z.infer<typeof EvaluationSchema>;

export const ScenarioResultSchema = z.object({
  scenario: ScenarioSchema,
  /** "error" means agent-chaos could not score the scenario. It never counts for or against the agent. */
  status: z.enum(['passed', 'failed', 'error']),
  endReason: z.enum(['user_done', 'max_turns', 'agent_error', 'harness_error']),
  transcript: z.array(TurnSchema),
  faultEvents: z.array(FaultEventSchema),
  evaluation: EvaluationSchema.nullable(),
  error: z.string().nullable(),
  durationMs: z.number(),
});
export type ScenarioResult = z.infer<typeof ScenarioResultSchema>;

// ---------------------------------------------------------------------------
// Run results
// ---------------------------------------------------------------------------

export const PromptChangeSchema = z.object({
  title: z.string(),
  rationale: z.string(),
  addresses: z.array(FailureTypeSchema),
  scenarioIds: z.array(z.string()),
});
export type PromptChange = z.infer<typeof PromptChangeSchema>;

export const PromptPatchSchema = z.object({
  source: z.enum(['llm', 'rules']),
  fileName: z.string(),
  diff: z.string(),
  patched: z.string(),
  changes: z.array(PromptChangeSchema),
});
export type PromptPatch = z.infer<typeof PromptPatchSchema>;

export const RunSummarySchema = z.object({
  /** Null when nothing could be scored. */
  score: z.number().nullable(),
  grade: z.enum(['A', 'B', 'C', 'D', 'F']).nullable(),
  passed: z.number().int(),
  failed: z.number().int(),
  errored: z.number().int(),
  dimensions: DimensionScoresSchema,
  failures: z.array(
    z.object({ type: FailureTypeSchema, count: z.number().int(), worst: SeveritySchema, scenarioIds: z.array(z.string()) }),
  ),
  personas: z.array(
    z.object({ id: PersonaIdSchema, passed: z.number().int(), total: z.number().int(), score: z.number() }),
  ),
  faults: z.array(
    z.object({ kind: FaultKindSchema, injected: z.number().int(), survived: z.number().int(), planned: z.number().int() }),
  ),
  latencyMs: z.object({ p50: z.number(), p95: z.number() }).nullable(),
  turns: z.number().int(),
});
export type RunSummary = z.infer<typeof RunSummarySchema>;

export const RunResultSchema = z.object({
  schemaVersion: z.literal(1),
  toolVersion: z.string(),
  mode: z.enum(['demo', 'live']),
  startedAt: z.string(),
  durationMs: z.number(),
  seed: z.number().int(),
  agent: z.object({ name: z.string(), description: z.string(), target: z.string() }),
  judge: z.object({ kind: z.enum(['llm', 'rules']), label: z.string() }),
  scenarioSource: z.enum(['llm', 'templates']),
  scenarios: z.array(ScenarioResultSchema),
  summary: RunSummarySchema,
  patch: PromptPatchSchema.nullable(),
  /** Requested faults the target could not receive, and why. */
  skippedFaults: z.array(z.object({ kind: FaultKindSchema, reason: z.string() })),
  warnings: z.array(z.string()),
  usage: z.object({ calls: z.number(), inputTokens: z.number(), outputTokens: z.number() }).nullable(),
});
export type RunResult = z.infer<typeof RunResultSchema>;
