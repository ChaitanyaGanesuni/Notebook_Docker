/** Shown wherever the council appears, so nobody mistakes a simulation for the person. */
export const SIMULATION_NOTE = "AI simulations, written from public interviews, books and talks. The real people take no part in this app and have not endorsed it.";

/** For files that leave the app. Nobody reading one can tap a face to see where it came from. */
export const EXPORT_NOTE =
  "The council members are AI simulations of public figures, not the people themselves. Nothing here is a quotation. The real people have not seen, said or endorsed any of it.";

/** A member's name as it appears in an exported file. */
export const exportName = (agent: { name: string; person: unknown }) => (agent.person ? `${agent.name} (simulated)` : agent.name);
