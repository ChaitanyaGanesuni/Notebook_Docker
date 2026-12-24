import type { CSSProperties, ReactNode } from "react";
import { shortName } from "@/lib/format";
import { colorOf, headTop, Portrait } from "./portrait";

/** The colour a scene takes from a person. Set it on any parent of a `.room`. */
export const whoStyle = (agentId: string) => ({ "--who": colorOf(agentId) }) as CSSProperties;

interface Props {
  agent: { id: string; name: string };
  talking?: boolean;
  className?: string;
  style?: CSSProperties;
  children?: ReactNode;
}

/** One person, printed large: the first name as a masthead with the head in front of it. */
export function Poster({ agent, talking, className = "", style, children }: Props) {
  const first = shortName(agent.name);
  return (
    <div className={`poster ${className}`} style={{ "--paper": colorOf(agent.id), "--letters": Math.max(4, first.length), "--head": headTop(agent.id), ...style } as CSSProperties}>
      <span className="poster-name" aria-hidden="true">
        {first}
      </span>
      <Portrait agentId={agent.id} talking={talking} className="poster-bust" />
      {children}
    </div>
  );
}
