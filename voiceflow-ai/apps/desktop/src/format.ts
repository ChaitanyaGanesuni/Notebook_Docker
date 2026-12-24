import type { Catalog } from "./api";

export { byDay, clock, joinSubject, plural, preview, splitSubject, timeOf, titleFrom, when, words } from "@voiceflow/ui";

export const megabytes = (b: number) => `${Math.round(b / 1_000_000)} MB`;

export const modeLabel = (c: Catalog, id: string) => c.modes.find((m) => m.id === id)?.label ?? id;
export const languageLabel = (c: Catalog, id: string | null) => (id ? (c.languages.find((l) => l.id === id)?.label ?? id) : "Not detected");

export const plainShortcut = (s: string) => s.replace(/Control/gi, "Ctrl").split("+").join(" + ");
