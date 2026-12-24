import type { ReactNode } from "react";

/* A small drawing of what each form looks like on the page, so it can be found at a glance. */

type Part = string;
const SHAPES: Record<string, Part[]> = {
  raw: ["wave", "wave", "wave", "wave"],
  clean: ["line", "line", "line", "half"],
  professional: ["head", "line", "line", "half"],
  formal: ["right", "line", "line", "sign"],
  casual: ["half", "line", "", "short"],
  email: ["subject", "rule", "line", "line", "half"],
  whatsapp: ["said", "reply"],
  long_form: ["head", "line", "line", "mid", "line"],
  summary: ["mark", "mark", "markhalf"],
  bullets: ["dot", "dot", "dot", "dot"],
  tasks: ["done", "box", "box", "box"],
  meeting_notes: ["mid", "dot", "dot", "mid", "box"],
  jira_ticket: ["tag", "line", "rule", "box", "box"],
  technical_docs: ["mid", "table", "code"],
  developer_explain: ["line", "code", "line"],
  translate: ["letters"],
  custom: ["line", "pen"],
};
const TALL: Record<string, number> = { said: 13, reply: 13, table: 12, code: 9, letters: 26, pen: 18 };

/** One part of a drawing. The page is 32 wide, with its text between 7 and 25. */
function part(p: Part, y: number, key: number): ReactNode {
  const line = (x1: number, x2: number, extra = {}) => <path key={key} d={`M${x1} ${y}H${x2}`} opacity=".5" {...extra} />;
  const strong = { stroke: "var(--accent)", strokeWidth: 2.4, opacity: 1 };
  switch (p) {
    case "line":
      return line(7, 25);
    case "half":
      return line(7, 18);
    case "short":
      return line(7, 14);
    case "right":
      return line(18, 25, strong);
    case "sign":
      return <path key={key} d={`M7 ${y + 1}c2-4 3-4 3 0s2 2 3-1 2-1 3 1h3`} stroke="var(--accent)" />;
    case "head":
      return line(7, 20, strong);
    case "mid":
      return line(7, 16, strong);
    case "rule":
      return <path key={key} d={`M5 ${y}H27`} opacity=".22" strokeWidth="1" />;
    case "subject":
      return (
        <g key={key}>
          <circle cx="8.5" cy={y} r="1.8" fill="var(--sun)" stroke="none" />
          <path d={`M13 ${y}H25`} {...strong} />
        </g>
      );
    case "wave":
      return <path key={key} d={`M7 ${y}c1.5 0 1.5-2.4 3-2.4s1.5 4.8 3 4.8 1.5-4.8 3-4.8 1.5 4.8 3 4.8 1.5-2.4 3-2.4h3`} opacity=".75" stroke="var(--voice)" />;
    case "mark":
    case "markhalf":
      return (
        <g key={key}>
          <path d={`M7 ${y}H${p === "mark" ? 25 : 17}`} stroke="var(--marker)" strokeWidth="5.5" strokeLinecap="butt" />
          <path d={`M7 ${y}H${p === "mark" ? 25 : 17}`} opacity=".7" />
        </g>
      );
    case "dot":
      return (
        <g key={key}>
          <circle cx="8.3" cy={y} r="1.5" fill="var(--accent)" stroke="none" />
          <path d={`M13 ${y}H${key % 2 ? 22 : 25}`} opacity=".5" />
        </g>
      );
    case "box":
    case "done":
      return (
        <g key={key}>
          <rect x="6.6" y={y - 2.2} width="4.4" height="4.4" rx="1.2" stroke="var(--accent)" strokeWidth="1.2" fill={p === "done" ? "var(--accent)" : "none"} />
          <path d={`M14 ${y}H${key % 2 ? 23 : 25}`} opacity={p === "done" ? 0.25 : 0.5} />
        </g>
      );
    case "tag":
      return (
        <g key={key}>
          <rect x="6.5" y={y - 2.6} width="8" height="5.2" rx="1.6" fill="var(--accent)" stroke="none" />
          <path d={`M18 ${y}H25`} opacity=".5" />
        </g>
      );
    case "table":
      return <path key={key} d={`M7 ${y - 1}h18v10H7zM7 ${y + 2.5}h18M13.5 ${y - 1}v10`} opacity=".55" strokeWidth="1.2" />;
    case "code":
      return <path key={key} d={`m10 ${y - 1}-3 3 3 3m12-6 3 3-3 3m-4.5-7-3 8`} stroke="var(--accent)" />;
    case "said":
      return <rect key={key} x="6" y={y - 3} width="15" height="9" rx="3.5" opacity=".5" />;
    case "reply":
      return <rect key={key} x="11" y={y - 3} width="15" height="9" rx="3.5" fill="var(--accent)" stroke="none" />;
    case "letters":
      return (
        <g key={key} stroke="none" fill="currentColor" fontFamily="var(--font-serif)" fontWeight="600">
          <text x="5.5" y={y + 9} fontSize="13">
            A
          </text>
          <text x="14.5" y={y + 22} fontSize="13" fill="var(--accent)">
            अ
          </text>
        </g>
      );
    case "pen":
      return <path key={key} d={`m9 ${y + 13} 1-4L21 ${y - 2}l3 3-11 11zM19 ${y}l3 3`} stroke="var(--accent)" />;
    default:
      return null;
  }
}

export function ModeGlyph({ mode, size = 34, className }: { mode: string; size?: number; className?: string }) {
  const shape = SHAPES[mode] ?? SHAPES.custom!;
  const heights = shape.map((p) => TALL[p] ?? 5.8);
  let y = 20 - heights.reduce((a, b) => a + b, 0) / 2 + 3;
  return (
    <svg width={size} height={size * 1.25} viewBox="0 0 32 40" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M5 1h16.5L30 9.5V36a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z" fill="var(--raised)" stroke="var(--rule)" strokeWidth="1.3" />
      <path d="M21.5 1v5.5a3 3 0 0 0 3 3H30" fill="var(--desk)" stroke="var(--rule)" strokeWidth="1.3" />
      {shape.map((p, i) => {
        const at = y;
        y += heights[i]!;
        return part(p, at, i);
      })}
    </svg>
  );
}
