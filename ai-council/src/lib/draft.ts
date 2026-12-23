"use client";

import type { Intake } from "./types";

const KEY = "ai-council-draft";

/** Keeps an unsent question on this device, so a phone call or a reload does not lose it. */
export function readDraft(): Partial<Intake> | null {
  try {
    return JSON.parse(window.sessionStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

export function saveDraft(draft: Partial<Intake> | null): void {
  try {
    if (draft) window.sessionStorage.setItem(KEY, JSON.stringify(draft));
    else window.sessionStorage.removeItem(KEY);
  } catch {
    // Storage can be full or switched off. The form still works.
  }
}
