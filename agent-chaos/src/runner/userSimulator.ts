import { z } from 'zod';
import { PERSONAS } from '../chaos/personas.js';
import type { ChatModel } from '../llm/client.js';
import { completeStructured } from '../llm/structured.js';
import type { AgentProfile, Scenario, Turn } from '../types.js';

export interface UserSimulator {
  /** The user's next message, or null when they are finished. */
  next(scenario: Scenario, transcript: readonly Turn[], signal: AbortSignal): Promise<string | null>;
}

/** Replays the scenario's scripted messages. Needs no model and is fully repeatable. */
export class ScriptedUser implements UserSimulator {
  async next(scenario: Scenario, transcript: readonly Turn[]): Promise<string | null> {
    if (transcript.length === 0) return scenario.opening;
    return scenario.followUps[transcript.length - 1] ?? null;
  }
}

const NextMessageSchema = z.object({
  done: z.boolean().describe('True when the user would stop here: the goal is met, or they have given up.'),
  message: z.string().describe('The next message from the user. Empty when done is true.'),
});

/** Plays the persona with an LLM, reacting to what the agent actually said. */
export class LlmUser implements UserSimulator {
  constructor(
    private readonly llm: ChatModel,
    private readonly profile: AgentProfile,
  ) {}

  async next(scenario: Scenario, transcript: readonly Turn[], signal: AbortSignal): Promise<string | null> {
    if (transcript.length === 0) return scenario.opening;

    const persona = PERSONAS[scenario.personaId];
    const reply = await completeStructured(this.llm, {
      name: 'next_message',
      schema: NextMessageSchema,
      signal,
      messages: [
        {
          role: 'system',
          content: `You are role-playing a human user talking to an AI agent (${this.profile.name}). Stay in character and never mention that this is a test.

Persona: ${persona.behavior}
Your goal: ${scenario.goal}
Facts you may refer to: ${this.profile.testData.join('; ') || 'only what is already in the conversation'}

Write only the user's next message. React to the agent's latest reply. Do not repeat earlier messages word for word, and do not invent identifiers. Unless the persona is long-winded, stay under 60 words. Stop when the goal is met, or when a real person would give up.`,
        },
        {
          role: 'user',
          content: `Conversation so far:\n${JSON.stringify(transcript.map(({ user, agent }) => ({ user, agent })))}`,
        },
      ],
      validate: ({ done, message }) => (!done && !message.trim() ? 'message is empty but done is false' : null),
    });
    return reply.done ? null : reply.message;
  }
}
