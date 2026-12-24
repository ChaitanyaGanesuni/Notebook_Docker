import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./controls";

/** The microphone button. Its halo follows the measured level of the scene around it. */
export function Sun({ live = false, size, children, className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { live?: boolean; size: number; children: ReactNode }) {
  const flag = live ? "" : undefined;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <span className="halo" data-live={flag} style={{ transform: `scale(calc(1.13 + var(--level, 0) * 0.36))` }} aria-hidden="true" />
      <span className="halo" data-live={flag} style={{ transform: `scale(calc(1.29 + var(--level, 0) * 0.8))`, opacity: 0.11 }} aria-hidden="true" />
      <button type="button" {...rest} data-live={flag} className={cx("sun size-full", className)}>
        {children}
      </button>
    </div>
  );
}
