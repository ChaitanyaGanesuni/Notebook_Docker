import data from "../../../packages/shared/transformations.json";

export const MODES = data.modes.filter((m) => m.needs_ai && m.id !== "custom");
export const modeLabel = (id: string) => data.modes.find((m) => m.id === id)?.label ?? id;
export const languageLabel = (id: string) => data.languages.find((l) => l.id === id)?.label ?? id;
