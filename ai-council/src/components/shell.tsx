"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const ITEMS = [
  { href: "/", label: "Home", icon: "M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4Z" },
  { href: "/new", label: "New meeting", icon: "M12 5v14M5 12h14" },
  { href: "/history", label: "History", icon: "M12 7v5l3.5 2M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4.5 4.5v3.2h3.2" },
  { href: "/settings", label: "Settings", icon: "M4 7h9m4 0h3M4 17h3m4 0h9M15 4.8v4.4M9 14.8v4.4" },
];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (path === "/login") return children;
  const current = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-gold focus:px-4 focus:py-2 focus:text-night">
        Skip to content
      </a>
      <header className="border-b border-line">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="font-serif text-xl tracking-tight">
            AI Council
          </Link>
          <nav aria-label="Main" className="hidden gap-1 sm:flex">
            {ITEMS.map((item) => (
              <Link key={item.href} href={item.href} aria-current={current(item.href) ? "page" : undefined} className={`rounded-lg px-3.5 py-2 transition-colors ${current(item.href) ? "bg-raised text-ink" : "text-soft hover:text-ink"}`}>
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 pt-6 pb-28 sm:pb-16">
        {children}
      </main>
      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-navy pb-[env(safe-area-inset-bottom)] sm:hidden">
        <div className="mx-auto flex max-w-md">
          {ITEMS.map((item) => (
            <Link key={item.href} href={item.href} aria-current={current(item.href) ? "page" : undefined} className={`flex min-h-15 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${current(item.href) ? "text-gold" : "text-soft"}`}>
              <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d={item.icon} />
              </svg>
              {item.label}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
