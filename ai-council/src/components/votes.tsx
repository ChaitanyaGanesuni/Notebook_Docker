import { OUTCOME_LABELS, VOTE_SHORT, type Outcome, type Vote } from "@/lib/types";

/** Background for each vote. The words are always printed on it, so colour never carries the meaning alone. */
export const VOTE_FILL: Record<Vote, string> = {
  APPROVE: "bg-approve",
  APPROVE_WITH_CONDITIONS: "bg-condition",
  REJECT: "bg-reject",
  NEED_MORE_INFORMATION: "bg-unsure",
};

export const OUTCOME_FILL: Record<Outcome, string> = {
  PROCEED: "bg-approve",
  PROCEED_WITH_CONDITIONS: "bg-condition",
  DO_NOT_PROCEED: "bg-reject",
  NEED_MORE_INFORMATION: "bg-unsure",
};

export function VoteChip({ vote, className = "" }: { vote: Vote; className?: string }) {
  return <span className={`stamp inline-block rounded-[5px] px-1.5 text-[0.75rem] leading-5 font-bold whitespace-nowrap text-print ${VOTE_FILL[vote]} ${className}`}>{VOTE_SHORT[vote]}</span>;
}

export function OutcomeBadge({ outcome }: { outcome: Outcome }) {
  return <span className={`inline-block rounded-[6px] px-2 text-sm leading-6 font-bold whitespace-nowrap text-print ${OUTCOME_FILL[outcome]}`}>{OUTCOME_LABELS[outcome]}</span>;
}
