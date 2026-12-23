import { z } from "zod";

const text = (max: number) => z.string().trim().min(1).max(max);

export const planSchema = z.object({
  statement: text(900).describe("One or two sentences introducing the plan."),
  tasks: z
    .array(
      z.object({
        key: z.string().trim().min(1).max(20).describe("Short id such as T1. Used in depends_on."),
        name: text(140).describe("Starts with a verb."),
        description: text(900),
        priority: z.enum(["critical", "high", "medium", "low"]),
        owner: text(60).describe("A role such as You, Accountant or Developer."),
        due_in_days: z.number().int().min(0).max(1095).describe("Days from the start date."),
        depends_on: z.array(z.string()).max(8),
        external_action: z
          .boolean()
          .describe("True when the task spends money, publishes, contacts people, signs something or changes a live system."),
        success_check: text(300).describe("How the person can tell it is finished."),
      }),
    )
    .min(3)
    .max(25),
});
export type PlanOutput = z.infer<typeof planSchema>;

const tableSchema = z.object({
  columns: z.array(z.string().max(80)).min(1).max(7),
  rows: z.array(z.array(z.string().max(500)).max(7)).max(60),
});

export const documentSchema = z.object({
  statement: text(900).describe("What this document is for, in one or two sentences."),
  title: text(140),
  sections: z
    .array(
      z.object({
        heading: text(140),
        paragraphs: z.array(text(2000)).max(6),
        bullets: z.array(text(700)).max(20),
        table: z.union([tableSchema, z.null()]),
        code: z.union([z.object({ language: z.string().max(30), text: z.string().max(12_000) }), z.null()]),
      }),
    )
    .min(1)
    .max(14),
  assumptions: z.array(text(500)).max(10),
});
export type DocumentContent = z.infer<typeof documentSchema>;

export const budgetSchema = z.object({
  statement: text(900).describe("What this budget covers, in one or two sentences."),
  title: text(140),
  currency: z.string().trim().min(1).max(8).describe("ISO code such as INR or USD."),
  months: z.number().int().min(1).max(24).describe("Months the budget covers."),
  available: z.union([z.number().min(0), z.null()]).describe("The person's total budget, or null if they gave none."),
  lines: z
    .array(
      z.object({
        item: text(140),
        category: text(60),
        frequency: z.enum(["one_time", "monthly"]),
        quantity: z.number().min(0),
        unit_cost: z.number().min(0),
        basis: text(300).describe("Where this price comes from and how to check it."),
        essential: z.boolean(),
      }),
    )
    .min(1)
    .max(40),
  assumptions: z.array(text(500)).max(10),
});
export type BudgetContent = z.infer<typeof budgetSchema>;

const scenarioSchema = z.object({
  price: z.number().min(0).describe("Price per unit sold."),
  units_first_month: z.number().min(0),
  monthly_growth_percent: z.number().min(-100).max(300),
  max_units: z.union([z.number().min(0), z.null()]).describe("Most units a month the person can deliver, or null."),
  variable_cost: z.number().min(0).describe("Cost to deliver one unit, including payment fees."),
  fixed_costs: z.number().min(0).describe("Fixed costs each month."),
  startup_cost: z.number().min(0),
  rationale: text(600),
});

export const projectionSchema = z.object({
  statement: text(900).describe("What this projection shows, in one or two sentences."),
  title: text(140),
  currency: z.string().trim().min(1).max(8).describe("ISO code such as INR or USD."),
  unit: text(60).describe("What one unit is, for example one client month."),
  months: z.number().int().min(3).max(24),
  scenarios: z.object({ worst: scenarioSchema, expected: scenarioSchema, best: scenarioSchema }),
  assumptions: z.array(text(500)).max(10),
});
export type ProjectionContent = z.infer<typeof projectionSchema>;

export type DeliverableContent =
  | { kind: "document"; data: DocumentContent; author: string }
  | { kind: "budget"; data: BudgetContent; author: string }
  | { kind: "projection"; data: ProjectionContent; author: string };
