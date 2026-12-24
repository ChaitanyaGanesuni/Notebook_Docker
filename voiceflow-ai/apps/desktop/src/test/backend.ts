import { emit } from "@tauri-apps/api/event";
import { mockIPC } from "@tauri-apps/api/mocks";
import { act } from "@testing-library/react";
import catalog from "../../../../packages/shared/transformations.json";
import type { Bootstrap, Outcome, Session, Settings } from "../api";
import { useApp } from "../store";

/* A stand-in for the Rust side. It is used only by these tests. */

export const settings: Settings = {
  onboarded: true, theme: "paper", shortcut: "Ctrl+Shift+Space", insert_mode: "preview", insert_method: "paste", restore_clipboard: true,
  microphone_id: null, input_language: "auto", mode: "clean", tone: "neutral", length: "auto", target_language: "", custom_instructions: "", template_id: null,
  stt_source: "local", llm_source: "api", local_model: "base", max_recording_minutes: 10, save_history: true, keep_audio_days: 0, keep_history_days: 0,
  typing_wpm: 40, launch_at_login: false, cloud_url: "", sync_enabled: false, sync_transcripts: false, sync_cursor: null, widget_at_rest: true, widget_position: null,
};

export const boot: Bootstrap = {
  settings,
  catalog: catalog as unknown as Bootstrap["catalog"],
  models: [{ id: "base", label: "Base", note: "", bytes: 147_951_465, installed: true }],
  presets: [
    { id: "openai", label: "OpenAI", base_url: "https://api.openai.com/v1", stt_model: "whisper-1", llm_model: "gpt-4o-mini" },
    { id: "custom", label: "Other OpenAI-compatible service", base_url: "", stt_model: "", llm_model: "" },
  ],
  stt: null, llm: null, cloud_email: null, has_ai: true, speech_goes_to: null, sends_text_away: false, shortcut_error: null, can_insert: true, os: "windows", version: "0.1.0",
};

export const idle: Session = { take: 0, phase: "idle", stage: null, progress: 0, elapsed_ms: 0, target: null, sent_to: null, outcome: null, error: null, can_retry: false };

export const outcome: Outcome = {
  transcription_id: "t1", raw_text: "um send it to Priya", text: "Send it to Priya.", subject: null, mode: "clean", language: "en", duration_ms: 2100,
  provider: "On this computer", used_ai: false, unsupported: [], shortened: false, transform_error: null, delivery: null, delivered: false,
};

type Handler = (args: Record<string, unknown>) => unknown;

export function backend(handlers: Record<string, Handler> = {}, bootstrap: Partial<Bootstrap> = {}) {
  const calls: { cmd: string; args: Record<string, unknown> }[] = [];
  const all: Record<string, Handler> = {
    bootstrap: () => ({ ...boot, ...bootstrap }),
    session_state: () => idle,
    save_settings: (a) => a.settings,
    list_templates: () => [],
    list_documents: () => [],
    list_transcriptions: () => [],
    list_microphones: () => [],
    ...handlers,
  };
  mockIPC(
    (cmd, args) => {
      calls.push({ cmd, args: (args ?? {}) as Record<string, unknown> });
      return all[cmd]?.((args ?? {}) as Record<string, unknown>);
    },
    { shouldMockEvents: true },
  );
  useApp.setState({ boot: { ...boot, ...bootstrap }, session: null, owner: "dictate", page: "dictate", toast: null, openDocument: null, settingsSection: "general" });
  return { calls, called: (cmd: string) => calls.filter((c) => c.cmd === cmd) };
}

export const session = (s: Partial<Session>) => act(() => emit("session", { ...idle, take: 1, ...s }));
