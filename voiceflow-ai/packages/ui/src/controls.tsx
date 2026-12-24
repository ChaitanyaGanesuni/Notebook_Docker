import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { motion } from "framer-motion";
import { Scene } from "./Scene";

/** One feel for everything that moves by itself. */
export const SPRING = { type: "spring", stiffness: 420, damping: 34, mass: 0.9 } as const;

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

const KIND = {
  primary: "bg-accent text-accent-ink shadow-sheet hover:brightness-110",
  quiet: "bg-raised text-ink ring-1 ring-inset ring-control/45 hover:ring-ink",
  plain: "text-ink hover:bg-accent-wash",
  danger: "bg-raised text-voice ring-1 ring-inset ring-voice/50 hover:bg-voice-wash",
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
        "inline-flex min-h-9 items-center justify-center gap-2 rounded-full px-4 py-1.5 text-sm font-semibold whitespace-nowrap transition duration-200 ease-out active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50",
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
      className={cx("inline-grid size-9 shrink-0 place-items-center rounded-full text-soft transition duration-200 ease-out hover:bg-accent-wash hover:text-ink active:scale-90 disabled:pointer-events-none disabled:opacity-35", className)}
    >
      {children}
    </button>
  );
}

export function Spinner() {
  return <span className="size-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />;
}

const FIELD = "w-full rounded-xl border border-control/45 bg-raised px-3.5 py-2.5 text-ink transition-colors placeholder:text-soft/80 hover:border-control focus:border-accent disabled:opacity-60";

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
export const Select = ({ className, ...p }: SelectHTMLAttributes<HTMLSelectElement>) => <select {...p} className={cx("select", FIELD, "pr-9", className)} />;

export function SearchField({ label, placeholder, value, onChange }: { label: string; placeholder: string; value: string; onChange: (v: string) => void }) {
  return (
    <span className="relative inline-flex items-center">
      <svg className="pointer-events-none absolute left-4 size-4 text-soft" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
        <path d="m11 11 3.5 3.5M12.5 7a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0z" />
      </svg>
      <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-60 rounded-full border border-control/45 bg-raised pr-4 pl-10.5 transition-[width,border-color] duration-300 ease-out placeholder:text-soft/80 hover:border-control focus:w-72 focus:border-accent" />
    </span>
  );
}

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
        className={cx("relative mt-0.5 h-7 w-12 shrink-0 rounded-full border transition-colors duration-300 disabled:opacity-50", checked ? "border-accent bg-accent" : "border-control bg-sheet")}
      >
        <motion.span
          initial={false}
          animate={{ x: checked ? 23 : 3, width: 20 }}
          transition={SPRING}
          className={cx("absolute top-[3px] left-0 h-5 rounded-full transition-colors duration-300", checked ? "bg-accent-ink" : "bg-control")}
        />
      </button>
    </div>
  );
}

/** A small set of choices shown together. */
export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { id: T; label: string }[]; onChange: (v: T) => void }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full bg-ink/[0.07] p-1">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          className={cx("relative rounded-full px-3.5 py-1 text-sm font-semibold whitespace-nowrap transition-colors duration-200", o.id === value ? "text-ink" : "text-soft hover:text-ink")}
        >
          {o.id === value && <motion.span layoutId={id} transition={SPRING} className="absolute inset-0 rounded-full bg-raised shadow-sheet" />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

export function Notice({ tone = "info", children, action }: { tone?: "info" | "error" | "check"; children: ReactNode; action?: ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cx("rise flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-2xl px-4 py-3 text-sm", tone === "error" ? "bg-voice-wash" : tone === "check" ? "bg-marker" : "bg-accent-wash")}
    >
      <div className="min-w-0 flex-1 basis-60">{children}</div>
      {action}
    </div>
  );
}

export function ProgressBar({ label, value, className }: { label: string; value: number | null; className?: string }) {
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value === null ? undefined : Math.round(value * 100)} className={cx("h-2 overflow-hidden rounded-full bg-ink/10", className)}>
      <div className={cx("h-full rounded-full bg-accent transition-[width] duration-300 ease-out", value === null && "w-1/3 animate-pulse")} style={value === null ? undefined : { width: `${value * 100}%` }} />
    </div>
  );
}

/** A page with nothing on it yet: the landscape, very quiet, and what to do next. */
export function Empty({ title, children, action, art = true }: { title: string; children?: ReactNode; action?: ReactNode; art?: boolean }) {
  return (
    <div className={cx("rise overflow-hidden rounded-3xl", art && "border border-rule shadow-sheet")}>
      {art && (
        <Scene mode="idle" horizon={0.6} scale={0.62} className="h-56" middle={<span className="absolute top-[24%] left-[68%] z-[1] size-20 rounded-full bg-[image:linear-gradient(var(--sun-edge),var(--sun))]" aria-hidden="true" />} />
      )}
      <div className={cx("grid justify-items-start gap-3", art ? "paper px-8 py-7" : "py-10")}>
        <h2 className="text-2xl">{title}</h2>
        {children && <p className="max-w-[58ch] text-soft">{children}</p>}
        {action && <div className="pt-1">{action}</div>}
      </div>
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
      className="dialog m-auto w-[min(34rem,calc(100vw-3rem))] rounded-3xl border border-rule bg-sheet p-0 text-ink shadow-lift"
    >
      {open && (
        <div className="grid gap-5 p-7">
          <h2 id={id} className="text-2xl">
            {title}
          </h2>
          {children}
          <div className="flex flex-wrap justify-end gap-2">{footer}</div>
        </div>
      )}
    </dialog>
  );
}
