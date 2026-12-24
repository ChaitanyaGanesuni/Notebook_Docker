import { shortName } from "./format";
import type { AgentProfile } from "./types";

/** The last council member a speaker has named so far, or null. */
export function addressed(text: string, people: Pick<AgentProfile, "id" | "name" | "person">[], speakerId: string): string | null {
  let found: string | null = null;
  let last = -1;
  for (const p of people) {
    if (p.id === speakerId) continue;
    // A custom expert may be called "The Auditor", where the first word alone would match anything.
    const name = (p.person ? shortName(p.name) : p.name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const match of text.matchAll(new RegExp(`(?<![\\p{L}])${name}(?![\\p{L}])`, "gu"))) {
      if (match.index > last) {
        last = match.index;
        found = p.id;
      }
    }
  }
  return found;
}
