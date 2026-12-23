import type { AgentProfile, Domain } from "@/lib/types";

export interface AgentDefinition extends AgentProfile {
  /** System instructions unique to this agent. */
  instructions: string;
  /** What this agent must do before it may call something a fact. */
  evidenceRequirements: string[];
  /** 0 to 5: how much this agent adds when a domain matters. Drives selection. */
  affinity: Partial<Record<Domain, number>>;
  /** Disclosed with every vote, because the role itself biases it. */
  roleDisclosure: string | null;
}

export const CHAIRMAN_ID = "chairman";
export const DEVILS_ADVOCATE_ID = "devils_advocate";
