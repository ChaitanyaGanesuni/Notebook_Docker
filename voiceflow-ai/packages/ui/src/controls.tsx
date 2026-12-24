import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const KIND = {
  primary: "bg-accent text-accent-ink hover:brightness-110 border border-transparent",
  quiet: "bg-raised text-ink border border-control/60 hover:border-ink",
  plain: "text-ink border border-transparent hover:bg-accent-wash",
  danger: "bg-raised text-voice border border-voice/60 hover:bg-voice-wash",
};

export function Button({
  kind = "quiet",
  busy = false,
  className,
  children,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: keyof typeof KIND; busy?: boolean }) {
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={cx(
        "inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-semibold whitespace-nowrap transition active:translate-y-px disabled:pointer-events-none disabled:opacity-50",
        KIND[kind],
        className,
      )}
    >
      {busy && <Spinner />}
      {children}
    </button>
  );
}

export function IconButton({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...rest}
      className={cx("inline-grid size-9 shrink-0 place-items-center rounded-lg text-soft transition hover:bg-accent-wash hover:text-ink disabled:pointer-events-none disabled:opacity-40", className)}
    >
      {children}
    </button>
  );
}

export function Spinner() {
  return <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}

const FIELD = "w-full rounded-lg border border-control/60 bg-raised px-3 py-2 text-ink placeholder:text-soft/80 focus:border-accent";

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode }) {
  const id = useId();
  const note = error || hint;
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children({ id, "aria-describedby": note ? `${id}-note` : undefined, "aria-invalid": error ? true : undefined })}
      {note && (
        <p id={`${id}-note`} className={cx("text-sm", error ? "text-voice" : "text-soft")}>
          {note}
        </p>
      )}
    </div>
  );
}

export const Input = ({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cx(FIELD, className)} />;
export const TextArea = ({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cx(FIELD, "resize-y", className)} />;
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx(FIELD, "pr-8", className)} />;

export function Switch({ label, hint, checked, onChange, disabled }: { label: string; hint?: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-6">
      <div>
        <label htmlFor={id} className="text-sm font-semibold">
          {label}
        </label>
        {hint && (
          <p id={`${id}-hint`} className="max-w-[60ch] text-sm text-soft">
            {hint}
          </p>
        )}
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx("relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition disabled:opacity-50", checked ? "border-accent bg-accent" : "border-control bg-sheet")}
      >
        <span className={cx("absolute top-1/2 left-0 size-4 -translate-y-1/2 rounded-full transition-transform", checked ? "translate-x-[1.35rem] bg-accent-ink" : "translate-x-[0.2rem] bg-control")} />
      </button>
    </div>
  );
}

/** A small set of choices shown together. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-lg border border-control/60 bg-raised p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          className={cx("rounded-md px-3 py-1 text-sm font-semibold whitespace-nowrap transition", o.id === value ? "bg-accent text-accent-ink" : "text-soft hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = "info", children, action }: { tone?: "info" | "error" | "check"; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx("flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg px-4 py-2.5 text-sm", tone === "error" ? "bg-voice-wash" : tone === "check" ? "bg-marker" : "bg-accent-wash")}
    >
      <div className="min-w-0 flex-1 basis-60">{children}</div>
      {action}
    </div>
  );
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid max-w-[46ch] justify-items-start gap-3 py-12">
      <h2 className="text-xl">{title}</h2>
      {children && <p className="text-soft">{children}</p>}
      {action}
    </div>
  );
}

export function Dialog({ open, title, onClose, children, footer }: { open: boolean; title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      className="m-auto w-[min(34rem,calc(100vw-3rem))] rounded-2xl border border-rule bg-sheet p-0 text-ink shadow-sheet backdrop:bg-black/40"
    >
      {open && (
        <div className="grid gap-5 p-6">
          <h2 id={id} className="text-xl">
            {title}
          </h2>
          {children}
          <div className="flex flex-wrap justify-end gap-2">{footer}</div>
        </div>
      )}
    </dialog>
  );
}
