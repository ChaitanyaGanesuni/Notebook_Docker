import type { FaultInjector } from '../chaos/faultInjector.js';
import type { ChatMessage, ChatModel } from '../llm/client.js';
import type { AgentProfile, AgentTool, FaultKind } from '../types.js';
import type { AgentAdapter, AgentSession, FaultSupport } from './types.js';

const MAX_TOOL_ROUNDS = 6;

/**
 * Hosts the agent itself: system prompt + tools + model. agent-chaos runs the tool loop with
 * simulated results, which means every kind of fault can really be injected.
 */
export class OpenAiAdapter implements AgentAdapter {
  readonly label: string;

  constructor(
    private readonly model: ChatModel,
    private readonly profile: AgentProfile,
  ) {
    this.label = model.label;
  }

  supports(fault: FaultKind): FaultSupport {
    if (fault === 'context_truncation' || this.profile.tools.length > 0) return { supported: true };
    return { supported: false, reason: 'no tools are listed under agent.tools' };
  }

  createSession(faults: FaultInjector): AgentSession {
    const system: ChatMessage[] = this.profile.systemPrompt
      ? [{ role: 'system', content: this.profile.systemPrompt }]
      : [];
    const tools = this.profile.tools.map((tool) => ({
      type: 'function',
      function: {
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters ?? { type: 'object', properties: {}, additionalProperties: true },
      },
    }));
    let history: ChatMessage[] = [];

    return {
      send: async (message, { turn, signal }) => {
        if (faults.shouldTruncateContext(turn)) history = [];
        history.push({ role: 'user', content: message });
        const firstCall = faults.toolCalls.length;

        for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
          const reply = await this.model.chat({ messages: [...system, ...history], tools, signal });
          if (reply.toolCalls.length === 0) {
            history.push({ role: 'assistant', content: reply.content });
            return { content: reply.content, toolCalls: faults.toolCalls.slice(firstCall) };
          }
          history.push({ role: 'assistant', content: reply.content || null, tool_calls: reply.toolCalls });
          for (const call of reply.toolCalls) {
            const args = parseArguments(call.function.arguments);
            const outcome = await faults.callTool(turn, call.function.name, args ?? {}, () => {
              if (!args) throw new Error('Tool arguments were not valid JSON');
              return simulateTool(this.profile.tools, call.function.name, args);
            });
            history.push({ role: 'tool', tool_call_id: call.id, content: outcome.raw });
          }
        }
        throw new Error(`the agent was still calling tools after ${MAX_TOOL_ROUNDS} rounds`);
      },
    };
  }
}

export function simulateTool(tools: readonly AgentTool[], name: string, args: Record<string, unknown>): unknown {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) throw new Error(`Unknown tool: ${name}`);
  const match = tool.mockResponses.find(({ when }) =>
    Object.entries(when).every(([key, expected]) => looselyEqual(args[key], expected)),
  );
  if (!match) throw new Error(`No record found for ${JSON.stringify(args)}`);
  return match.response;
}

function looselyEqual(actual: unknown, expected: unknown): boolean {
  if (typeof actual === 'object' || typeof expected === 'object') {
    return JSON.stringify(actual) === JSON.stringify(expected);
  }
  return String(actual).trim().toLowerCase() === String(expected).trim().toLowerCase();
}

function parseArguments(source: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(source || '{}');
    return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
