/** Calendar day in the learner's time zone, as the UTC-midnight Date that a DATE column stores. */
export function localDay(at: Date, timezone: string): Date {
  let day: string;
  try {
    day = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  } catch {
    day = at.toISOString().slice(0, 10);
  }
  return new Date(`${day}T00:00:00.000Z`);
}

export const addDays = (day: Date, n: number): Date => new Date(day.getTime() + n * 86_400_000);
export const isoDay = (day: Date): string => day.toISOString().slice(0, 10);
export const daysBetween = (a: Date, b: Date): number => Math.round((b.getTime() - a.getTime()) / 86_400_000);
