import { z } from "zod";
import type { AgentDefinition } from "@/agents/types";
import { DOMAINS } from "@/lib/types";

/** What a person can define about their own expert. */
export const customAgentSchema = z.object({
  name: z.string().trim().min(2, "Give the expert a name.").max(30),
  role: z.string().trim().min(2, "Give the expert a role.").max(50),
  description: z.string().trim().min(10, "Say in one sentence what this expert does.").max(240),
  expertise: z.array(z.string().trim().min(2).max(50)).min(1, "List at least one area of expertise.").max(6),
  personality: z.string().trim().max(240).default("Clear and direct."),
  instructions: z.string().trim().min(30, "Describe how this expert should think, in at least a sentence or two.").max(4000),
  domains: z.array(z.enum(DOMAINS)).min(1, "Choose at least one topic this expert covers.").max(4),
});
export type CustomAgentInput = z.infer<typeof customAgentSchema>;

export function toDefinition(id: string, input: CustomAgentInput): AgentDefinition {
  const { domains, ...rest } = input;
  return {
    ...rest,
    id,
    custom: true,
    person: null,
    voice: null,
    seat: id,
    evidenceRequirements: ["Back claims with a cited source, a calculation or an honest label.", "Say what would change your mind."],
    limitations: ["An AI model with no work history, licence or personal experience.", "Written by the user, so its focus reflects what they asked for."],
    // The first topic is the speciality, the others count for less.
    affinity: Object.fromEntries(domains.map((d, i) => [d, i === 0 ? 5 : 3])),
    roleDisclosure: null,
  };
}
