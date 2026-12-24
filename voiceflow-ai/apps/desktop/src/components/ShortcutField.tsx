import { Button, cx } from "@voiceflow/ui";
import { useState } from "react";
import { plainShortcut } from "../format";
import { useApp, useBoot } from "../store";
import { Keys } from "./Token";

const NAMED: Record<string, string> = { " ": "Space", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right" };

/** Turns a key press into the form Tauri expects, or explains why it cannot be a global shortcut. */
export function readShortcut(e: { key: string; code: string; ctrlKey: boolean; altKey: boolean; shiftKey: boolean; metaKey: boolean }): { shortcut?: string; problem?: string } {
  if (["Control", "Alt", "Shift", "Meta", "AltGraph"].includes(e.key)) return {};
  const letter = /^Key([A-Z])$/.exec(e.code)?.[1] ?? /^Digit(\d)$/.exec(e.code)?.[1];
  const key = letter ?? NAMED[e.key] ?? (/^F\d{1,2}$/.test(e.key) ? e.key : null);
  if (!key) return { problem: "Use a letter, a number, Space, an arrow or a function key." };
  const mods = [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(Boolean) as string[];
  const real = mods.filter((m) => m !== "Shift");
  if (!real.length && !/^F\d/.test(key)) return { problem: "Add Ctrl, Alt or the Windows key, so that typing still works." };
  return { shortcut: [...mods, key].join("+") };
}

export function ShortcutField() {
  const { settings, shortcut_error } = useBoot();
  const { patch, say } = useApp();
  const [recording, setRecording] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const press = async (e: React.KeyboardEvent) => {
    if (!recording) return;
    e.preventDefault();
    if (e.key === "Escape") return setRecording(false);
    const { shortcut, problem } = readShortcut(e);
    setProblem(problem ?? null);
    if (!shortcut) return;
    setRecording(false);
    if (await patch({ shortcut })) say(`Shortcut set to ${plainShortcut(shortcut)}`);
  };
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          aria-label={recording ? "Press the new shortcut" : `Shortcut: ${plainShortcut(settings.shortcut)}. Press to change.`}
          onClick={() => (setRecording(true), setProblem(null))}
          onBlur={() => setRecording(false)}
          onKeyDown={(e) => void press(e)}
          className={cx("grid min-h-14 min-w-64 place-items-center rounded-2xl border-2 border-dashed px-6 py-2.5 transition-colors duration-200", recording ? "border-voice bg-voice-wash" : "border-control/50 hover:border-accent")}
        >
          {recording ? <span className="font-semibold">Press the new keys</span> : <span className="text-lg"><Keys shortcut={settings.shortcut} /></span>}
        </button>
        {settings.shortcut !== "Ctrl+Shift+Space" && (
          <Button kind="plain" onClick={() => void patch({ shortcut: "Ctrl+Shift+Space" })}>
            Use Ctrl + Shift + Space
          </Button>
        )}
      </div>
      {(problem || shortcut_error) && (
        <p role="alert" className="text-sm text-voice">
          {problem ?? shortcut_error}
        </p>
      )}
    </div>
  );
}
