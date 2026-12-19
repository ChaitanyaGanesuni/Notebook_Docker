import React from "react";
import { useCurrentFrame } from "remotion";

/**
 * World-space animated flow arrow: draws on with `progress` (0..1),
 * then marching dashes show the direction of flow. Lives inside the world <svg>.
 */
export const FlowArrow: React.FC<{
  d: string;
  progress: number;
  color?: string;
  width?: number;
  opacity?: number;
  dashed?: boolean;
  head?: boolean;
  id: string;
}> = ({ d, progress, color = "#ffffff", width = 14, opacity = 1, dashed = true, head = true, id }) => {
  const f = useCurrentFrame();
  if (progress <= 0.001 || opacity <= 0.001) return null;
  const p = Math.min(1, progress);
  return (
    <g opacity={opacity}>
      <defs>
        <marker id={`ah-${id}`} viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto-start-reverse" markerUnits="strokeWidth">
          <path d="M 0 0 L 10 5 L 0 10 Z" fill={color} stroke="#1d1a17" strokeWidth={1.2} strokeLinejoin="round" />
        </marker>
      </defs>
      <path d={d} pathLength={1} fill="none" stroke="#1d1a17" strokeWidth={width + 8} strokeLinecap="round" strokeDasharray={`${p} 2`} opacity={0.55} />
      <path
        d={d}
        pathLength={1}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={`${p} 2`}
        markerEnd={head && p > 0.97 ? `url(#ah-${id})` : undefined}
      />
      {dashed && p > 0.97 && (
        <path d={d} fill="none" stroke="#1d1a17" strokeOpacity={0.35} strokeWidth={width * 0.35} strokeLinecap="round" strokeDasharray={`${width * 1.2} ${width * 1.8}`} strokeDashoffset={-f * 4} />
      )}
    </g>
  );
};
