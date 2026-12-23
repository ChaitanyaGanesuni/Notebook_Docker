import type { DeliverableContent } from "./schemas";

/** Every document the council can write, who writes it and what it must contain. */

type DeliverableKind = DeliverableContent["kind"];

export const DELIVERABLE_GROUPS = {
  business: "Business",
  software: "Software",
  marketing: "Marketing",
  career: "Career",
  incident: "Incident",
  research: "Research",
} as const;
export type DeliverableGroup = keyof typeof DELIVERABLE_GROUPS;

interface Spec {
  label: string;
  group: DeliverableGroup;
  kind: DeliverableKind;
  /** Which specialist writes it. */
  author: string;
  brief: string;
}

const spec = <T extends Record<string, Spec>>(value: T) => value;

export const DELIVERABLES = spec({
  business_model: {
    label: "Business model",
    group: "business",
    kind: "document",
    author: "strategist",
    brief: "Describe the customer, the problem, the offer, why they would choose it, price, channels, what it costs to deliver, key activities and partners, and the riskiest assumption. End with one table comparing the offer with what customers use today.",
  },
  validation_checklist: {
    label: "Market validation checklist",
    group: "business",
    kind: "document",
    author: "market_researcher",
    brief: "A checklist that tests real demand before serious money is spent. Use a table with test, how to run it, cost, days needed, pass line and fail line. Add an interview script of 6 to 8 neutral questions and say what result would stop the project.",
  },
  revenue_projection: {
    label: "Revenue projection",
    group: "business",
    kind: "projection",
    author: "financial_analyst",
    brief: "Give inputs for worst, expected and best cases. The app does the month-by-month arithmetic, so give only the inputs. Respect the person's hours when setting max_units.",
  },
  budget: {
    label: "Budget",
    group: "business",
    kind: "budget",
    author: "financial_analyst",
    brief: "List every cost with quantity and unit cost. The app does the sums, so never put totals in the lines. Include a contingency line and the costs people forget.",
  },
  acquisition_strategy: {
    label: "Customer acquisition strategy",
    group: "business",
    kind: "document",
    author: "market_researcher",
    brief: "Rank up to four channels that fit the budget and hours. For each give the exact first steps, a sample message, weekly effort, what to measure and when to drop it.",
  },
  roadmap_90: {
    label: "30/60/90-day roadmap",
    group: "business",
    kind: "document",
    author: "execution_specialist",
    brief: "Three sections: days 1 to 30, 31 to 60 and 61 to 90. Each has a goal, a table of actions with hours and result, and a decision gate with numbers. Show that weekly hours fit.",
  },
  architecture: {
    label: "Architecture",
    group: "software",
    kind: "document",
    author: "technical_architect",
    brief: "Cover the requirements it serves, components, data flow, technology choices with one alternative each, failure handling, cost to run and what changes at ten times the load. Include one component diagram as plain text in a code block.",
  },
  database_schema: {
    label: "Database schema",
    group: "software",
    kind: "document",
    author: "technical_architect",
    brief: "Give the complete schema as SQL in a code block, then explain keys, indexes, constraints and how data is migrated and backed up.",
  },
  api_spec: {
    label: "API specification",
    group: "software",
    kind: "document",
    author: "technical_architect",
    brief: "List every endpoint in a table with method, path, purpose and who may call it. Then give request and response JSON examples for the most important ones, error format, pagination and rate limits.",
  },
  dev_tasks: {
    label: "Development tasks",
    group: "software",
    kind: "document",
    author: "execution_specialist",
    brief: "Break the build into small tasks in a table with id, task, depends on, estimate and done when. Group them by milestone and put the riskiest unknown first.",
  },
  security_checklist: {
    label: "Security checklist",
    group: "software",
    kind: "document",
    author: "risk_analyst",
    brief: "A checklist specific to this system covering sign-in, permissions, input handling, secrets, data protection, dependencies, logging and incident response. Use a table with check, why it matters here and how to verify.",
  },
  test_cases: {
    label: "Test cases",
    group: "software",
    kind: "document",
    author: "technical_architect",
    brief: "Tables of test cases for the main paths, edge cases and failures, with id, given, when, then and test level. Point out what must be tested by hand.",
  },
  deployment_plan: {
    label: "Deployment plan",
    group: "software",
    kind: "document",
    author: "execution_specialist",
    brief: "Environments, release steps in order, configuration and secrets, database changes, checks after release, rollback steps with the trigger for using them, monitoring and backup. The app never deploys: every step is for a person to run.",
  },
  content_calendar: {
    label: "Content calendar",
    group: "marketing",
    kind: "document",
    author: "customer_advocate",
    brief: "Four weeks in a table with day, channel, format, topic, hook and purpose. Fit it to the person's hours, then write out the first three posts in full.",
  },
  campaign_strategy: {
    label: "Campaign strategy",
    group: "marketing",
    kind: "document",
    author: "market_researcher",
    brief: "Goal with a number, audience, message, offer, channels with reasons, timeline, creative ideas, budget split and the test plan with stop and scale rules.",
  },
  audience_personas: {
    label: "Audience personas",
    group: "marketing",
    kind: "document",
    author: "customer_advocate",
    brief: "Two or three personas with situation, goal, frustration, where they spend time, what they buy today, objections and the words they use. Mark every invented detail as an assumption and list how to check it.",
  },
  marketing_budget: {
    label: "Marketing budget",
    group: "marketing",
    kind: "budget",
    author: "financial_analyst",
    brief: "List every marketing cost with quantity and unit cost: ads, tools, content and a test reserve. The app does the sums, so never put totals in the lines.",
  },
  marketing_metrics: {
    label: "Performance metrics",
    group: "marketing",
    kind: "document",
    author: "market_researcher",
    brief: "A table of the few numbers that matter with definition, how to measure it for free, starting target, warning level and what to do about it. Then a 15-minute weekly review routine.",
  },
  skills_gap: {
    label: "Skills gap analysis",
    group: "career",
    kind: "document",
    author: "customer_advocate",
    brief: "A table of the skills the target role needs with why it matters, the person's level as far as the case shows, the gap and how to prove it. Say which gaps to ignore for now.",
  },
  learning_roadmap: {
    label: "Learning roadmap",
    group: "career",
    kind: "document",
    author: "execution_specialist",
    brief: "Week-by-week plan that fits the person's hours: topic, practice, output and a self-check. Prefer free material described by type. Do not invent course names or links.",
  },
  portfolio_projects: {
    label: "Portfolio projects",
    group: "career",
    kind: "document",
    author: "innovation_expert",
    brief: "Three to five projects that prove the missing skills. For each: the problem, what to build, scope limit, skills shown, hours, how to present it and what an interviewer would ask.",
  },
  interview_prep: {
    label: "Interview preparation",
    group: "career",
    kind: "document",
    author: "devils_advocate",
    brief: "Likely questions by round, what a good answer shows, story outlines the person must fill in from their own experience, hard questions about gaps, questions to ask and a practice schedule. Never invent experience for them.",
  },
  incident_timeline: {
    label: "Incident timeline",
    group: "incident",
    kind: "document",
    author: "execution_specialist",
    brief: "A table of what is known from the case with time, event, source and certainty. Mark unknown times as unknown. List the timeline gaps that matter and where to find the answer.",
  },
  root_causes: {
    label: "Probable root causes",
    group: "incident",
    kind: "document",
    author: "technical_architect",
    brief: "Hypotheses ranked by likelihood. For each: why it fits the symptoms, what does not fit, the evidence that would confirm it and the evidence that would rule it out. Say plainly that none is confirmed yet.",
  },
  evidence_required: {
    label: "Evidence to collect",
    group: "incident",
    kind: "document",
    author: "risk_analyst",
    brief: "A table of evidence with where it is, how to collect it read-only, what it would prove, how soon it may be lost and who owns it. Put the evidence that disappears first at the top.",
  },
  containment_plan: {
    label: "Containment",
    group: "incident",
    kind: "document",
    author: "technical_architect",
    brief: "Ordered steps to stop harm, safest and most reversible first. For each: action, expected effect, risk, how to undo it and who must approve. Commands are examples for a person to review and run. The app runs nothing.",
  },
  remediation_plan: {
    label: "Permanent fix",
    group: "incident",
    kind: "document",
    author: "technical_architect",
    brief: "The lasting fix for the most likely causes, how to test it before release, release and rollback steps, and how to confirm it worked. Say which steps depend on a cause that is not yet confirmed.",
  },
  prevention_checklist: {
    label: "Prevention checklist",
    group: "incident",
    kind: "document",
    author: "risk_analyst",
    brief: "Changes that would have prevented this, detected it sooner or made it smaller. Use a table with change, type, effort, owner and how to check it still works. Add alert rules and a short note template for the review.",
  },
  research_plan: {
    label: "Research plan",
    group: "research",
    kind: "document",
    author: "market_researcher",
    brief: "The questions that would change the decision, ranked. For each: why it matters, the best kind of source, exact search terms, how to judge the answer and time needed. Finish with what each answer would lead to.",
  },
  decision_brief: {
    label: "One-page decision brief",
    group: "research",
    kind: "document",
    author: "strategist",
    brief: "A brief someone who missed the meeting can read in two minutes: the decision, why, what was rejected and why, main risks, what is still unknown and what is needed from the reader.",
  },
});

export type DeliverableType = keyof typeof DELIVERABLES;
export const DELIVERABLE_TYPES = Object.keys(DELIVERABLES) as DeliverableType[];

const GROUP_FOR_CATEGORY: Record<string, DeliverableGroup> = {
  entrepreneurship: "business",
  business_strategy: "business",
  finance: "business",
  sales: "business",
  product_management: "business",
  software_engineering: "software",
  ai_technology: "software",
  marketing: "marketing",
  career: "career",
  incident: "incident",
  research: "research",
  general: "research",
};

export function groupForCategory(category: string | null): DeliverableGroup {
  return GROUP_FOR_CATEGORY[category ?? ""] ?? "research";
}
