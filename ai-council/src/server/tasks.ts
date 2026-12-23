import { z } from "zod";
import { TASK_PRIORITIES, TASK_STATUSES } from "@/database/records";

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use a date like 2027-01-31.")
  .refine((v) => {
    // JavaScript quietly turns 31 February into 3 March.
    const at = new Date(`${v}T00:00:00Z`);
    return !Number.isNaN(at.getTime()) && at.toISOString().startsWith(v);
  }, "That date does not exist.");

export const taskFields = z.object({
  name: z.string().trim().min(1, "Give the task a name.").max(140),
  description: z.string().trim().max(1000),
  priority: z.enum(TASK_PRIORITIES),
  owner: z.string().trim().min(1, "Say who does it.").max(60),
  status: z.enum(TASK_STATUSES),
  deadline: date.nullable(),
  dependsOn: z.array(z.string().max(60)).max(20),
  progress: z.number().int().min(0).max(100),
  externalAction: z.boolean(),
  successCheck: z.string().trim().max(300),
});
