"use client";

import type { ReactNode } from "react";
import type { AgentProfile } from "@/lib/types";
import { SIMULATION_NOTE } from "@/lib/simulation";
import { Poster } from "./poster";
import { Sheet } from "./ui";

/** Who a council member is modelled on, how they think, and where that comes from. */
export function PersonaSheet({ agent, onClose, children }: { agent: AgentProfile | null; onClose: () => void; children?: ReactNode }) {
  return (
    <Sheet open={agent !== null} onClose={onClose} title={agent?.name ?? ""}>
      {agent && (
        <>
          <Persona agent={agent} />
          {children && <div className="mt-6 border-t border-line pt-5">{children}</div>}
        </>
      )}
    </Sheet>
  );
}

export function Persona({ agent }: { agent: AgentProfile }) {
  const { person } = agent;
  return (
    <div className="space-y-6">
      <Poster agent={agent} className="-mx-5 h-60" />
      <div>
        <p className="text-lg font-semibold">{agent.role}</p>
        {person && (
          <p className="text-soft">
            {person.knownFor}
            {person.years && ` (${person.years})`}
          </p>
        )}
        <p className="mt-2 text-soft">{agent.description}</p>
      </div>

      {person && (
        <>
          <section>
            <h3 className="text-sm font-semibold text-faint">Asks first</h3>
            <p className="mt-1 font-serif text-2xl leading-snug text-balance">{person.lens}</p>
          </section>
          <section>
            <h3 className="mb-2 font-semibold">How {agent.name} thinks</h3>
            <ul className="space-y-2 text-soft">
              {person.principles.map((p) => (
                <li key={p} className="border-l-2 border-line-strong pl-3">
                  {p}
                </li>
              ))}
            </ul>
          </section>
          {person.phrases.length > 0 && (
            <section>
              <h3 className="mb-2 font-semibold">On the record</h3>
              <ul className="space-y-3">
                {person.phrases.map((p) => (
                  <li key={p.text}>
                    <q className="font-serif text-lg leading-snug">{p.text}</q>
                    <a href={p.url} target="_blank" rel="noreferrer noopener" className="block py-1 text-sm text-link underline underline-offset-3">
                      {p.source}
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <section>
        <h3 className="mb-2 font-semibold">Limits</h3>
        <ul className="space-y-1.5 text-sm text-soft">
          {agent.limitations.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>

      {person && (
        <section className="text-sm">
          <h3 className="mb-1 font-semibold">Drawn from</h3>
          <ul>
            {person.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noreferrer noopener" className="inline-block py-1 text-link underline underline-offset-3">
                  {s.title}
                </a>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-faint">{SIMULATION_NOTE}</p>
        </section>
      )}
    </div>
  );
}
