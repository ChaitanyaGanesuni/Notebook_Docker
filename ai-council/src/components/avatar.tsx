import { colorOf, Portrait } from "./portrait";

/** A small face on that person's colour. The name always stands next to it, so it is hidden from screen readers. */
export function Avatar({ agentId, talking = false, className = "size-11" }: { agentId: string; talking?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`inline-block shrink-0 overflow-hidden rounded-md align-top ${className}`} style={{ background: colorOf(agentId) }}>
      <Portrait agentId={agentId} talking={talking} crop="face" className="block size-full" />
    </span>
  );
}

/** Several faces in a row, side by side like a contact sheet. */
export function Faces({ ids, className = "size-9" }: { ids: string[]; className?: string }) {
  return (
    <span aria-hidden="true" className="inline-flex shrink-0 overflow-hidden rounded-md">
      {ids.map((id) => (
        <Avatar key={id} agentId={id} className={`rounded-none ${className}`} />
      ))}
    </span>
  );
}
