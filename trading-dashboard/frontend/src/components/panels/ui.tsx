"use client";
import type { ReactNode } from "react";

export function Section({ title, aside, children }: { title: string; aside?: ReactNode; children: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-4 last:border-0">
      <div className="mb-2.5 flex items-baseline justify-between gap-3">
        <h3 className="text-[13px] font-semibold">{title}</h3>
        {aside && <span className="text-[12px] text-faint">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

export function Toggle({ on, onChange, label, hint }: { on: boolean; onChange: () => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={onChange} className="flex w-full items-center justify-between gap-4 py-2 text-left">
      <span>
        <span className="block text-[13px]">{label}</span>
        {hint && <span className="block text-[12px] leading-snug text-faint">{hint}</span>}
      </span>
      <span className={`relative h-5 w-9 flex-none rounded-full transition-colors ${on ? "bg-up" : "bg-hover"}`} aria-hidden>
        <i className={`absolute top-0.5 size-4 rounded-full transition-[left] ${on ? "left-[18px] bg-bg" : "left-0.5 bg-muted"}`} />
      </span>
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg bg-raised p-0.5">
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={o.id === value} onClick={() => onChange(o.id)} className={`h-7 rounded-md px-2.5 text-[12px] font-semibold whitespace-nowrap ${o.id === value ? "bg-hover text-ink shadow-sm" : "text-muted hover:text-ink"}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const tone = (n: number) => (n > 0 ? "text-up" : n < 0 ? "text-down" : "text-muted");

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center">
      <p className="text-[13.5px] font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1.5 max-w-[300px] text-[13px] leading-relaxed text-muted">{children}</div>}
    </div>
  );
}
