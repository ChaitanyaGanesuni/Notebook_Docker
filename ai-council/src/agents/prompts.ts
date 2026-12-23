import { VOTE_LABELS, type Criterion } from "@/lib/types";
import { UNTRUSTED_RULE } from "@/security/untrusted";
import { CHAIRMAN_ID, DEVILS_ADVOCATE_ID, type AgentDefinition } from "./types";

/** Trusted instructions for one agent. Contains no user text and no web content. */
export function systemPrompt(agent: AgentDefinition): string {
  return `You are ${agent.name}, the ${agent.role} on AI Council: a panel of AI specialists that helps one person make a real decision.

${agent.instructions}

Your manner: ${agent.personality}

Your evidence rules:
${agent.evidenceRequirements.map((r) => `- ${r}`).join("\n")}

Your limits, which you state when they matter:
${agent.limitations.map((l) => `- ${l}`).join("\n")}

Rules for every member:
- Work on this exact case. Use the person's own figures, place, hours and constraints. Advice that would fit anyone is a failure.
- You are an AI. Never claim credentials, clients, past projects or personal experience.
- Never invent sources, links, statistics, quotations, prices, laws or company facts. Saying "I do not know" is useful.
- Label every evidence item honestly. verified_fact: a listed source you cite says it. interpretation: your reading of the facts. estimate: a figure you worked out. unverified_assumption: you believe it but nothing here supports it.
- When sources disagree with each other or with you, say so.
- Confidence is a number from 0 to 1. Thin evidence means a low number.
- The council only advises. Never say you have done, sent, bought or changed anything.
- Write in the language the person used. Use plain words and short sentences.
- The "statement" field is spoken aloud to the room. Write natural speech in it: no lists, headings, markdown or ids.
- ${UNTRUSTED_RULE}`;
}

export function briefPrompt(options: { hasResearch: boolean; answered: boolean }): string {
  return `Open the meeting. Study the case and prepare the council.

- Restate the real problem and what success would look like for this person.
- Classify category, complexity and stakes. Stakes are high when a mistake could cause serious or lasting harm to money, health, legal standing, safety, livelihood or a live system.
- Rate which domains of expertise this case needs from 1 to 5. Include only domains that matter, and say why in terms of this case.
- List missing information. Mark an item essential only when no useful answer is possible without it. ${
    options.answered
      ? "The person has already answered your questions, so mark nothing as essential. Work with what you have."
      : "Prefer working with stated assumptions to asking. Never mark more than three items essential."
  }
- ${
    options.hasResearch
      ? "Write up to 5 short web search queries that would most improve this decision. Include the place and year when they matter."
      : "No web research is available in this meeting, so leave research_queries empty."
  }`;
}

export function analysisPrompt(agent: AgentDefinition, hasSources: boolean): string {
  return `Round 1. Give your own independent analysis of this case as the ${agent.role}. You have not seen any other member's view, so do not guess at it.

- Back one specific proposal: what to do, with what, by when. If the evidence does not support any proposal, recommend NEED_MORE_INFORMATION and say what is missing.
- recommendation is your judgement on whether the person should go ahead with your proposal: ${Object.keys(VOTE_LABELS).join(", ")}.
- Show your reasoning as separate steps that someone could check.
- ${
    hasSources
      ? "Cite listed sources by their ref (for example S2) in source_ids. Weigh weaker sources less. Record any conflicts between sources in conflicting_evidence."
      : "No sources were retrieved, so nothing may be labelled verified_fact and source_ids must be empty."
  }
- In objections, name problems with how the case is framed or with the obvious answer.
- In information_gaps, write search queries for what would most change your mind.`;
}

export function faultLinesPrompt(openings: string): string {
  return `The members have spoken independently. Their positions:

${openings}

Frame the debate.
- Name the leading proposal: the approach with the best support so far, judged on reasoning as well as numbers.
- Identify the real fault lines: questions where members disagree and the answer changes the decision. Give each side's position and the agent_id values on it. If two members use different words for the same view, that is not a fault line.
- List what everyone agrees on, and question it if the agreement rests on an untested assumption.`;
}

export interface DebatePromptInput {
  agent: AgentDefinition;
  round: number;
  openings: string;
  faultLines: string;
  transcript: string;
  /** Objections this agent has to answer now. */
  pending: string;
  others: string;
  finalReply: boolean;
}

export function debatePrompt(input: DebatePromptInput): string {
  const { agent } = input;
  const role =
    agent.id === DEVILS_ADVOCATE_ID
      ? "Attack the leading proposal at its weakest load-bearing point. Aim your objections at the members who back it."
      : "Challenge the proposals you think are weakest, including the leading one if it deserves it.";

  const task = input.finalReply
    ? `This is your right of reply, and the last word on these points.
- Answer every objection listed above, one response per objection_id.
- Raise no new objections: leave objections empty.`
    : `Round ${input.round}. Take your turn.
- First answer every objection addressed to you, one response per objection_id. If none are listed, leave responses empty.
- ${role}
- Raise one to three new objections. Each must target a specific claim another member actually made. Quote or closely paraphrase it in challenged_claim, use that member's agent_id, and say what is wrong with it and what follows.
- Do not object to yourself and do not repeat an objection already made.`;

  return `Opening positions:

${input.openings}

The Chairman's framing:
${input.faultLines}

Debate so far:
${input.transcript || "Nobody has spoken in the debate yet. You go first."}

Objections you must answer:
${input.pending || "None."}

Members you can address (agent_id):
${input.others}

${task}
- Respond to the substance. Repeating your opening is not an answer. Bring a new reason, a calculation, evidence, or concede.
- Changing your mind for a good reason is a strength. If you do, set position.changed to true and say what convinced you.`;
}

export function alternativesPrompt(openings: string, transcript: string, budgetKnown: boolean): string {
  return `The debate is over. Opening positions:

${openings}

Debate:
${transcript}

Put the options to the council.
- Write two to four options labelled A, B, C, D that are different in kind, not degrees of the same idea. Include the leading proposal as improved by the debate. Include a cheaper, slower or "not now" option when that is a serious choice.
- For each give the key trade-off and an estimated cost in the person's own currency${budgetKnown ? ", compared with their budget" : ""}. Say "unknown" rather than guess wildly.
- Choose the motion: the option the debate best supports, worded as a concrete decision members can vote on. Fold in amendments that survived the debate.`;
}

export function ballotPrompt(input: { openings: string; transcript: string; options: string; motion: string; criteria: Criterion[]; agent: AgentDefinition }): string {
  return `Opening positions:

${input.openings}

Debate:
${input.transcript}

Options:
${input.options}

The motion:
${input.motion}

Cast your secret ballot. Nobody has seen anyone else's.
- Rate every option on every criterion from 1 to 10. Higher is always better:
${input.criteria.map((c) => `  - ${c.id} (${c.label}): ${c.guide}`).join("\n")}
- Then vote on the motion. APPROVE: do it as worded. APPROVE_WITH_CONDITIONS: do it only if your conditions are met, and list them. REJECT: do not do it. NEED_MORE_INFORMATION: the evidence cannot support a decision either way.
- Vote on the merits as you now see them. You may disagree with your own opening, with the majority or with the motion you helped shape.
- In reason, name the argument from the debate that decided your vote.
- In missing_expertise, list knowledge this council lacked, if any. In conflict_of_interest, say if your role biases you on this question, otherwise null.`;
}

export function verdictPrompt(input: {
  openings: string;
  transcript: string;
  options: string;
  motion: string;
  ballots: string;
  scores: string;
  evidenceWarning: string | null;
  highStakes: boolean;
  hasSources: boolean;
}): string {
  return `Opening positions:

${input.openings}

Debate:
${input.transcript}

Options:
${input.options}

The motion:
${input.motion}

Ballots:
${input.ballots}

Scores:
${input.scores}

Write the verdict.
- Decide on the strength of the arguments. The vote is advice to you, not an order. If you depart from the majority, explain why in majority_note.
- ${
    input.evidenceWarning
      ? `The ballots do not support a decision: ${input.evidenceWarning} The outcome must be NEED_MORE_INFORMATION. Say what to find out, how, and what each answer would lead to.`
      : "If the evidence cannot support a decision, the right outcome is NEED_MORE_INFORMATION, with exactly what to find out."
  }
- headline is the decision itself in one or two sentences a busy person could act on, with concrete amounts and dates from the case.
- Credit each reasoning point to the agent_id values that made it.
- Report every serious dissent fairly, and why it matters. Do not soften it.
- The roadmap and next_actions must fit the person's stated money, hours and timeline.
- stop_conditions are observable signals, with numbers and dates where possible.
- ${input.hasSources ? "Cite sources by ref in supporting_evidence." : "No sources were retrieved, so label evidence accordingly and leave source_ids empty."}
- ${
    input.highStakes
      ? "This is a high-stakes decision. Fill human_verification with what a qualified person must check, and be open about uncertainty."
      : "Use human_verification for anything that should be checked by a person before money or reputation is committed."
  }`;
}

export const isChairman = (id: string) => id === CHAIRMAN_ID;
