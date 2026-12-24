import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { App } from "../App";
import { useApp } from "../store";
import { Widget } from "../widget";
import { backend, boot, outcome, session, settings } from "./backend";

const user = userEvent.setup();
/** Finds a paragraph by its whole text, because results appear word by word in separate elements. */
const paragraph = (text: string) => screen.getByText((_, e) => e?.tagName === "P" && e.textContent === text);
const open = async (page: string) => user.click(await screen.findByRole("button", { name: page }));

describe("Dictate", () => {
  it("starts and stops a recording", async () => {
    const b = backend();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Start dictating" }));
    expect(b.called("session_start")[0]!.args).toEqual({ meeting: false, consent: false, fromWidget: false });
    await session({ phase: "recording" });
    await user.click(await screen.findByRole("button", { name: "Stop" }));
    expect(b.called("session_stop")).toHaveLength(1);
  });

  it("shows the result, rewrites it, and can undo", async () => {
    const b = backend({ transform: () => ({ text: "Please send it to Priya.", subject: null, provider: "p", model: "m", used_ai: true, unsupported: ["Monday"], shortened: false }) });
    render(<App />);
    await session({ phase: "completed", outcome });
    const result = await screen.findByRole("textbox", { name: "Result" });
    expect(result).toHaveValue("Send it to Priya.");

    await user.click(screen.getByRole("button", { name: "Professional" }));
    await waitFor(() => expect(result).toHaveValue("Please send it to Priya."));
    // The source is what was said, not the earlier rewrite.
    expect(b.called("transform")[0]!.args.request).toMatchObject({ mode: "professional", text: outcome.raw_text });
    expect(screen.getByText(/Check “Monday”/)).toBeInTheDocument();
    const saved = () => b.called("update_transcription").at(-1)?.args;
    await waitFor(() => expect(saved()).toMatchObject({ text: "Please send it to Priya.", mode: "professional" }), { timeout: 2000 });

    await user.click(screen.getByRole("button", { name: /Undo/ }));
    expect(result).toHaveValue("Send it to Priya.");
    // Undoing a saved rewrite is saved too.
    await waitFor(() => expect(saved()).toMatchObject({ id: "t1", text: "Send it to Priya.", mode: "clean" }), { timeout: 2000 });

    await user.click(screen.getByRole("radio", { name: "Compare" }));
    expect(paragraph(outcome.raw_text)).toBeInTheDocument();
  });

  it("keeps the words when the AI step fails", async () => {
    backend();
    render(<App />);
    await session({ phase: "completed", outcome: { ...outcome, mode: "raw", text: outcome.raw_text, transform_error: { code: "invalid_api_key", message: "OpenAI rejected the API key.", transient: false } } });
    expect(await screen.findByText(/raw transcript, because rewriting it failed. OpenAI rejected/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Result" })).toHaveValue(outcome.raw_text);
    await user.click(screen.getByRole("button", { name: "Open Providers" }));
    expect(await screen.findByRole("heading", { name: "Transcription" })).toBeInTheDocument();
  });

  it("offers this computer when a service fails", async () => {
    const b = backend({}, { settings: { ...settings, stt_source: "api" } });
    render(<App />);
    await session({ phase: "error", can_retry: true, error: { code: "network", message: "OpenAI could not be reached.", transient: true } });
    await user.click(await screen.findByRole("button", { name: "Transcribe on this computer" }));
    expect(b.called("session_retry")[0]!.args).toEqual({ onDevice: true });
  });

  it("says where the recording goes", async () => {
    backend({}, { speech_goes_to: "OpenAI" });
    render(<App />);
    expect(await screen.findByText(/recording is sent to OpenAI/)).toBeInTheDocument();
  });
});

describe("Documents", () => {
  it("puts a dictation at the cursor", async () => {
    const doc = { id: "d1", title: "Plan", content: "First. Last.", kind: "document", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" };
    const b = backend({ list_documents: () => [doc], save_document: (a) => ({ ...doc, ...a }) });
    render(<App />);
    await open("Documents");
    await user.click(await screen.findByRole("button", { name: /Plan/ }));
    const area = screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Document text" });
    area.setSelectionRange(6, 6);
    await user.click(screen.getByRole("button", { name: "Dictate here" }));
    await session({ phase: "completed", take: 5, outcome: { ...outcome, text: "Middle." } });
    await waitFor(() => expect(area).toHaveValue("First.\n\nMiddle. Last."));
    await waitFor(() => expect(b.called("save_document").at(-1)!.args).toMatchObject({ id: "d1", content: "First.\n\nMiddle. Last." }), { timeout: 2000 });
  });
});

describe("Meetings", () => {
  it("does not record without consent, then writes notes", async () => {
    const b = backend({
      get_transcription: () => ({ segments: [{ start_ms: 0, end_ms: 900, text: "Hello." }, { start_ms: 61_000, end_ms: 62_000, text: "Bye." }] }),
      transform: () => ({ text: "## Summary\nShort.", subject: null, provider: "p", model: "m", used_ai: true, unsupported: [], shortened: true }),
    });
    render(<App />);
    await open("Meetings");
    expect(screen.getByRole("button", { name: "Record meeting" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Choose a file" })).toBeDisabled();
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Record meeting" }));
    expect(b.called("session_start")[0]!.args).toMatchObject({ meeting: true, consent: true });
    await session({ phase: "completed", outcome: { ...outcome, mode: "raw", raw_text: "Hello. Bye." } });
    expect(await screen.findByRole("textbox", { name: "Result" })).toHaveValue("## Summary\nShort.");
    await user.click(screen.getByRole("radio", { name: "With times" }));
    expect(screen.getByText("1:01")).toBeInTheDocument();
  });
});

describe("Settings", () => {
  it("sends a new key once and never shows it again", async () => {
    const b = backend({}, { llm: { config: { preset: "openai", base_url: "https://api.openai.com/v1", model: "gpt-4o-mini" }, label: "OpenAI", has_key: true } });
    render(<App />);
    await open("Settings");
    await open("Providers");
    const key = await screen.findByLabelText("API key");
    expect(key).toHaveValue("");
    await user.type(key, "sk-test");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(b.called("save_provider")[0]!.args).toMatchObject({ kind: "llm", apiKey: "sk-test" });
    await waitFor(() => expect(key).toHaveValue(""));
  });

  it("deletes data only after typing the word", async () => {
    const b = backend();
    render(<App />);
    await open("Settings");
    await open("Privacy");
    await user.click(screen.getByRole("button", { name: "Delete my data" }));
    const dialog = screen.getByRole("dialog");
    const confirm = within(dialog).getByRole("button", { name: "Delete my data" });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole("textbox"), "delete");
    await user.click(confirm);
    expect(b.called("erase_everything")).toHaveLength(1);
  });

  it("shows a refused shortcut and keeps the old one", async () => {
    backend({
      save_settings: () => {
        throw { code: "invalid_input", message: "Ctrl+K is already used by another app.", transient: false };
      },
    });
    render(<App />);
    await open("Settings");
    await open("Shortcut and typing");
    await user.click(screen.getByRole("button", { name: /^Shortcut:/ }));
    await user.keyboard("{Control>}k{/Control}");
    expect(await screen.findByRole("alert")).toHaveTextContent("already used by another app");
    expect(useApp.getState().boot!.settings.shortcut).toBe("Ctrl+Shift+Space");
  });
});

describe("Usage", () => {
  it("shows no invented numbers before the first dictation", async () => {
    backend({ analytics: () => ({ words: 0, sessions: 0, audio_ms: 0, minutes_saved_estimate: 0, typing_wpm: 40, languages: [], modes: [], daily: [], monthly: [] }) });
    render(<App />);
    await open("Usage");
    expect(await screen.findByText("Nothing to count yet")).toBeInTheDocument();
  });
});

describe("Startup", () => {
  it("shows an error it can recover from", async () => {
    let broken = true;
    backend({
      bootstrap: () => {
        if (broken) throw { code: "storage", message: "disk is full", transient: false };
        return boot;
      },
    });
    act(() => useApp.setState({ boot: null }));
    render(<App />);
    expect(await screen.findByRole("alert")).toHaveTextContent("disk is full");
    broken = false;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Start dictating" })).toBeInTheDocument();
  });
});

describe("Widget", () => {
  it("shows each state with its actions", async () => {
    const b = backend();
    render(<Widget />);
    await user.click(await screen.findByRole("button", { name: "Start dictating" }));
    expect(b.called("session_start")[0]!.args).toMatchObject({ fromWidget: true });

    await session({ phase: "recording", elapsed_ms: 3000 });
    for (const name of ["Pause", "Discard (Esc)", "Stop"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();
    expect(screen.getByLabelText("Recording")).toHaveTextContent("0:03");
    await session({ phase: "paused", elapsed_ms: 3000 });
    expect(screen.getByRole("button", { name: "Resume" })).toBeInTheDocument();

    await session({ phase: "processing", stage: "transforming" });
    expect(screen.getByRole("status")).toHaveTextContent("Writing…");

    await session({ phase: "completed", target: { app: "Notepad", title: "x" }, outcome, can_retry: true });
    expect(paragraph("Send it to Priya.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Insert" }));
    expect(b.called("session_insert")).toHaveLength(1);
    for (const name of ["Copy", "Retry"]) expect(screen.getByRole("button", { name })).toBeInTheDocument();

    await session({ phase: "completed", outcome: { ...outcome, delivered: true, delivery: "Inserted into Notepad" } });
    expect(screen.getByText("Inserted into Notepad")).toHaveAttribute("role", "status");

    await session({ phase: "error", error: { code: "no_microphone", message: "No microphone was found.", transient: false } });
    expect(screen.getByRole("alert")).toHaveTextContent("No microphone was found.");
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});
