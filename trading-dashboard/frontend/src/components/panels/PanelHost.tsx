"use client";
import type { Panel } from "@/lib/store/prefs";
export function PanelHost({ panel }: { panel: Panel }) { return <div>{panel}</div>; }
