import { OUTCOME_LABELS, VOTE_SHORT, type Outcome, type Vote } from "@/lib/types";

export const VOTE_TONE: Record<Vote, { text: string; border: string; fill: string }> = {
  APPROVE: { text: "text-approve", border: "border-approve/60", fill: "bg-approve" },
  APPROVE_WITH_CONDITIONS: { text: "text-condition", border: "border-condition/60", fill: "bg-condition" },
  REJECT: { text: "text-reject", border: "border-reject/60", fill: "bg-reject" },
  NEED_MORE_INFORMATION: { text: "text-unsure", border: "border-unsure/60", fill: "bg-unsure" },
};

const OUTCOME_TONE: Record<Outcome, string> = {
  PROCEED: "text-approve border-approve/70",
  PROCEED_WITH_CONDITIONS: "text-gold border-gold/70",
  DO_NOT_PROCEED: "text-reject border-reject/70",
  NEED_MORE_INFORMATION: "text-unsure border-unsure/70",
};

export function VoteChip({ vote, className = "" }: { vote: Vote; className?: string }) {
  const tone = VOTE_TONE[vote];
  return <span className={`inline-block rounded-md border bg-night/70 px-1.5 text-[0.75rem] leading-5 font-semibold whitespace-nowrap ${tone.text} ${tone.border} ${className}`}>{VOTE_SHORT[vote]}</span>;
}

export function OutcomeBadge({ outcome, large = false }: { outcome: Outcome; large?: boolean }) {
  return (
    <span className={`inline-block rounded-lg border-2 font-bold ${large ? "px-4 py-1.5 text-xl" : "px-2 py-0.5 text-sm"} ${OUTCOME_TONE[outcome]}`}>{OUTCOME_LABELS[outcome]}</span>
  );
}
