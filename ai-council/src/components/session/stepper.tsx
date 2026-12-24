import type { Stage } from "@/lib/types";

const STEPS: { label: string; stages: Stage[] }[] = [
  { label: "Brief", stages: ["brief"] },
  { label: "Openings", stages: ["research", "independent_analysis"] },
  { label: "Fault lines", stages: ["fault_lines"] },
  { label: "Debate", stages: ["debate", "right_of_reply"] },
  { label: "Vote", stages: ["alternatives", "ballot"] },
  { label: "Verdict", stages: ["verdict"] },
];

export function stepIndex(stage: Stage | null): number {
  return Math.max(0, STEPS.findIndex((s) => stage && s.stages.includes(stage)));
}

/** Where the meeting is. On a phone only the current step is written out. */
export function Stepper({ stage, done = false }: { stage: Stage | null; done?: boolean }) {
  const current = stepIndex(stage);
  return (
    <ol aria-label="Meeting progress" className="flex items-center gap-1.5 sm:gap-2">
      {STEPS.map((step, i) => {
        const state = done || i < current ? "past" : i === current ? "now" : "next";
        return (
          <li key={step.label} aria-current={state === "now" ? "step" : undefined} className={`flex items-center gap-2 ${state === "now" ? "" : "flex-1 sm:flex-none"}`}>
            <span className={`hidden rounded-full border px-3 py-1 text-sm sm:block ${state === "now" ? "border-accent bg-accent font-semibold text-print" : state === "past" ? "border-line-strong text-soft" : "border-line text-faint"}`}>{step.label}</span>
            {state === "now" ? (
              <span className="rounded-full bg-accent px-3 py-1 text-sm font-semibold text-print sm:hidden">{step.label}</span>
            ) : (
              <span className={`h-1 flex-1 rounded-full sm:hidden ${state === "past" ? "bg-accent/60" : "bg-line"}`}>
                <span className="sr-only">
                  {step.label}
                  {state === "past" ? ", finished" : ""}
                </span>
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
