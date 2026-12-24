import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { readShortcut } from "../components/ShortcutField";
import { useUndo } from "../components/useUndo";
import { joinSubject, splitSubject, titleFrom } from "../format";
import { saved } from "../pages/Usage";

const key = (key: string, code: string, mods: Partial<Record<"ctrlKey" | "altKey" | "shiftKey" | "metaKey", boolean>> = {}) => ({ key, code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, ...mods });

describe("readShortcut", () => {
  it("reads modifiers and the physical key", () => {
    expect(readShortcut(key(" ", "Space", { ctrlKey: true, shiftKey: true }))).toEqual({ shortcut: "Ctrl+Shift+Space" });
    // Alt changes the character on many layouts, so the physical key counts.
    expect(readShortcut(key("ß", "KeyS", { altKey: true }))).toEqual({ shortcut: "Alt+S" });
    expect(readShortcut(key("F9", "F9"))).toEqual({ shortcut: "F9" });
  });
  it("waits while only modifiers are down", () => {
    expect(readShortcut(key("Control", "ControlLeft", { ctrlKey: true }))).toEqual({});
  });
  it("refuses keys that would break typing", () => {
    expect(readShortcut(key("a", "KeyA")).problem).toMatch(/Add Ctrl/);
    expect(readShortcut(key("A", "KeyA", { shiftKey: true })).problem).toMatch(/Add Ctrl/);
  });
});

describe("useUndo", () => {
  it("joins a burst of typing into one step and keeps rewrites separate", () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useUndo("a"));
    act(() => result.current.set("a rewrite"));
    act(() => result.current.set("a rewrite!", "typed"));
    vi.advanceTimersByTime(100);
    act(() => result.current.set("a rewrite!!", "typed"));
    act(() => result.current.undo());
    expect(result.current.value).toBe("a rewrite");
    act(() => result.current.undo());
    expect(result.current.value).toBe("a");
    expect(result.current.canUndo).toBe(false);
    act(() => result.current.redo());
    act(() => result.current.redo());
    expect(result.current.value).toBe("a rewrite!!");
    vi.useRealTimers();
  });
  it("drops the redo steps after a new edit", () => {
    const { result } = renderHook(() => useUndo("a"));
    act(() => result.current.set("b"));
    act(() => result.current.undo());
    act(() => result.current.set("c"));
    expect(result.current.canRedo).toBe(false);
  });
});

describe("format", () => {
  it("round-trips an email subject", () => {
    expect(splitSubject(joinSubject("Friday", "Hi,\n\nSee you."))).toEqual({ subject: "Friday", body: "Hi,\n\nSee you." });
    expect(splitSubject("No subject here")).toEqual({ subject: null, body: "No subject here" });
  });
  it("makes a title from the first line", () => {
    expect(titleFrom("## Summary\nText")).toBe("Summary");
    expect(titleFrom("- [ ] Call Ravi")).toBe("Call Ravi");
    expect(titleFrom("")).toBe("Untitled");
    expect(titleFrom("word ".repeat(30)).length).toBeLessThanOrEqual(61);
  });
  it("writes time saved in hours and minutes", () => {
    expect([saved(12), saved(60), saved(95)]).toEqual(["12 min", "1 h", "1 h 35 min"]);
  });
});
