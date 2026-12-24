import type { ReactNode } from "react";
import { cx } from "./controls";

export interface PlanInfo {
  id: string;
  name: string;
  limits: {
    transcription_minutes: number;
    transformations: number;
    history_days: number | null;
    all_modes: boolean;
    custom_instructions: boolean;
    workspaces: boolean;
  };
  price: string | null;
}

export interface CloudUsage {
  plan: string;
  status: string;
  period_start: string;
  period_end: string;
  used: { transcription_minutes: number; transformations: number };
  plans: PlanInfo[];
  payments_available: boolean;
}

const ROWS: { label: string; show: (l: PlanInfo["limits"]) => string }[] = [
  { label: "Transcription each month", show: (l) => `${l.transcription_minutes.toLocaleString()} minutes` },
  { label: "AI rewrites each month", show: (l) => l.transformations.toLocaleString() },
  { label: "Forms", show: (l) => (l.all_modes ? "All" : "Clean up, summary, bullet points") },
  { label: "Your own instructions", show: (l) => (l.custom_instructions ? "Yes" : "No") },
  { label: "Synced transcripts kept", show: (l) => (l.history_days === null ? "Until you delete them" : `${l.history_days} days`) },
  { label: "Team workspaces", show: (l) => (l.workspaces ? "Yes" : "No") },
];

/** What an account may use, what it has used, and every plan. `choose` adds a button under a plan. */
export function PlanDetails({ u, choose }: { u: CloudUsage; choose?: (plan: PlanInfo) => ReactNode }) {
  const plan = u.plans.find((p) => p.id === u.plan);
  const end = new Date(u.period_end).toLocaleDateString(undefined, { day: "numeric", month: "long" });
  const mine = (p: PlanInfo) => p.id === u.plan;
  return (
    <>
      <p className="max-w-[62ch]">
        You have the <strong className="font-semibold">{plan?.name ?? u.plan}</strong> plan. These limits cover only work done by VoiceFlow Cloud, and start again on {end}.
      </p>
      <div className="grid max-w-xl gap-4">
        <Meter label="Transcription" used={u.used.transcription_minutes} limit={plan?.limits.transcription_minutes ?? null} unit="minutes" />
        <Meter label="AI rewriting" used={u.used.transformations} limit={plan?.limits.transformations ?? null} unit="requests" />
      </div>
      <div className="-mx-1 overflow-x-auto px-1">
        <table className="w-full min-w-[34rem] border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-left align-bottom">
              <td />
              {u.plans.map((p) => (
                <th key={p.id} scope="col" className={cx("rounded-t-2xl px-4 pt-4 pb-3 font-normal", mine(p) && "bg-accent-wash")}>
                  <span className="block font-serif text-2xl font-medium">{p.name}</span>
                  <span className="text-soft">{mine(p) ? "Your plan" : (p.price ?? (p.id === "free" ? "No charge" : ""))}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.label}>
                <th scope="row" className="border-t border-rule py-2.5 pr-4 text-left font-semibold">
                  {r.label}
                </th>
                {u.plans.map((p) => (
                  <td key={p.id} className={cx("border-t border-rule px-4 py-2.5 tabular-nums", mine(p) && "bg-accent-wash")}>
                    {r.show(p.limits)}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td />
              {u.plans.map((p) => (
                <td key={p.id} className={cx("rounded-b-2xl px-4 pt-2 pb-4", mine(p) && "bg-accent-wash")}>
                  {!mine(p) && choose?.(p)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      {!u.payments_available && <p className="text-sm text-soft">This server does not take payments. Ask its administrator to change your plan.</p>}
    </>
  );
}

function Meter({ label, used, limit, unit }: { label: string; used: number; limit: number | null; unit: string }) {
  const shown = Math.round(used * 10) / 10;
  return (
    <div className="grid gap-1.5">
      <div className="flex justify-between text-sm">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums">{limit === null ? `${shown.toLocaleString()} ${unit}` : `${shown.toLocaleString()} of ${limit.toLocaleString()} ${unit}`}</span>
      </div>
      {limit !== null && (
        <div className="h-2.5 overflow-hidden rounded-full bg-accent-wash" role="meter" aria-label={label} aria-valuenow={shown} aria-valuemin={0} aria-valuemax={limit}>
          <div className={used >= limit ? "fill-x h-full rounded-full bg-voice" : "fill-x h-full rounded-full bg-bar"} style={{ width: `${Math.min(100, (used / limit) * 100)}%` }} />
        </div>
      )}
    </div>
  );
}
