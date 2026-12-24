/** Dates and numbers for display. Times are shown in the reader's own time zone once the page has loaded. */

export function shortDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(Date.UTC(y, m - 1, d));
}

export const percent = (n: number) => `${Math.round(n * 100)}%`;

export function usd(n: number): string {
  if (n === 0) return "$0";
  if (n < 0.01) return "under $0.01";
  return `$${n.toFixed(n < 10 ? 2 : 0)}`;
}

export function compact(n: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** How members address each other, and what fits under a small portrait. */
export const shortName = (name: string) => name.split(/\s+/)[0];
