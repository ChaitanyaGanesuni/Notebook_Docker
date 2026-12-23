"use client";

import Link from "next/link";
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from "react";

type Variant = "primary" | "secondary" | "quiet" | "danger";

const LOOK: Record<Variant, string> = {
  primary: "bg-gold text-[#1a1408] font-semibold hover:bg-[#e6c07a] active:bg-[#c99d4f]",
  secondary: "border border-line-strong bg-raised text-ink hover:border-faint active:bg-line",
  quiet: "text-soft hover:text-ink hover:bg-raised active:bg-line",
  danger: "border border-reject/50 text-reject hover:bg-reject/10 active:bg-reject/20",
};

const base = (variant: Variant, className = "") =>
  `inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-center transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${LOOK[variant]} ${className}`;

export function Button({ variant = "secondary", busy = false, className, children, disabled, ...props }: ComponentProps<"button"> & { variant?: Variant; busy?: boolean }) {
  return (
    <button type="button" {...props} disabled={disabled || busy} aria-busy={busy || undefined} className={base(variant, className)}>
      {children}
    </button>
  );
}

export function ButtonLink({ variant = "secondary", className, ...props }: ComponentProps<typeof Link> & { variant?: Variant; className?: string }) {
  return <Link {...props} className={base(variant, className)} />;
}

export function Card({ className = "", ...props }: ComponentProps<"section">) {
  return <section {...props} className={`rounded-card border border-line bg-panel p-4 sm:p-5 ${className}`} />;
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string; children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode }) {
  const id = useId();
  const noteId = `${id}-note`;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block font-medium">
        {label}
      </label>
      {children({ id, describedBy: hint || error ? noteId : undefined, invalid: Boolean(error) })}
      {(error || hint) && (
        <p id={noteId} className={`mt-1.5 text-sm ${error ? "text-reject" : "text-faint"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "warning" | "error"; title?: string; children?: ReactNode; action?: ReactNode }) {
  const look = { info: "border-cyan/35 bg-cyan/8", warning: "border-gold/40 bg-gold/8", error: "border-reject/45 bg-reject/8" }[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-card border p-4 ${look}`}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className="prose-line mt-1 text-soft">{children}</div>}
      {action && <div className="mt-3 flex flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function Tag({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "gold" | "cyan" }) {
  const look = { plain: "border-line-strong text-soft", gold: "border-gold/50 text-gold", cyan: "border-cyan/45 text-cyan" }[tone];
  return <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.8rem] font-medium whitespace-nowrap ${look}`}>{children}</span>;
}

/** Bottom sheet on phones, centred dialog on larger screens. Uses the native dialog for focus and Escape. */
export function Sheet({ open, onClose, title, children, wide = false }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => event.target === ref.current && onClose()}
      className={`mx-auto mt-auto mb-0 w-full rounded-t-2xl border border-line-strong bg-panel p-0 text-ink backdrop:bg-black/65 sm:my-auto sm:rounded-2xl ${wide ? "max-w-4xl" : "max-w-xl"}`}
    >
      {open && (
        <div className="max-h-[88dvh] overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 id={titleId} className="font-serif text-2xl leading-tight">
              {title}
            </h2>
            <Button variant="quiet" className="-mt-1 -mr-2 px-3" onClick={onClose}>
              Close
            </Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

export function Heading({ children, note, action }: { children: ReactNode; note?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      <div>
        <h2 className="font-serif text-[1.45rem] leading-tight">{children}</h2>
        {note && <p className="mt-0.5 text-sm text-faint">{note}</p>}
      </div>
      {action}
    </div>
  );
}
