"use client";

import { useState } from "react";
import type { AgentProfile } from "@/lib/types";
import { PersonaSheet } from "./persona";
import { Poster } from "./poster";

/** The people you can put your question to. Each poster opens to show how that person thinks. */
export function Lineup({ agents }: { agents: AgentProfile[] }) {
  const [open, setOpen] = useState<AgentProfile | null>(null);
  return (
    <>
      <ul aria-label="The council" className="grid grid-cols-5 lg:grid-cols-10">
        {agents.map((agent) => (
          <li key={agent.id}>
            <button type="button" onClick={() => setOpen(agent)} aria-label={`${agent.name}, ${agent.role}`} className="group block w-full">
              <Poster agent={agent} className="h-32 sm:h-44 lg:h-60 [&_.poster-bust]:transition-transform [&_.poster-bust]:duration-300 group-hover:[&_.poster-bust]:-translate-y-[3%]" />
            </button>
          </li>
        ))}
      </ul>
      <PersonaSheet agent={open} onClose={() => setOpen(null)} />
    </>
  );
}
