import { emit } from "@tauri-apps/api/event";
import { mockIPC } from "@tauri-apps/api/mocks";
import catalog from "../../../packages/shared/transformations.json";
import type { Bootstrap, Doc, Outcome, Session, Settings, Transcription } from "../src/api";

/* Sample data for looking at the interface in a browser, without the Rust side.
   Nothing here is part of the app: vite.config.ts builds only index.html and widget.html. */

const ago = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const params = new URLSearchParams(location.search);

let settings: Settings = {
  onboarded: !params.has("setup"), theme: params.get("theme") === "dark" ? "dark" : "paper", shortcut: "Ctrl+Shift+Space", insert_mode: "preview", insert_method: "paste", restore_clipboard: true,
  microphone_id: null, input_language: "auto", mode: "email", tone: "friendly", length: "auto", target_language: "en", custom_instructions: "", template_id: null,
  stt_source: "local", llm_source: "api", local_model: "base", max_recording_minutes: 10, save_history: true, keep_audio_days: 0, keep_history_days: 0,
  typing_wpm: 40, launch_at_login: true, cloud_url: "", sync_enabled: false, sync_transcripts: false, sync_cursor: null, widget_at_rest: true, widget_position: null,
};
const boot = (): Bootstrap => ({
  settings,
  catalog: catalog as unknown as Bootstrap["catalog"],
  models: [
    { id: "base", label: "Base", note: "Quick on any laptop. Good for English.", bytes: 147_951_465, installed: true },
    { id: "small", label: "Small", note: "More accurate English, and usable Hindi.", bytes: 487_601_967, installed: false },
    { id: "large", label: "Large turbo", note: "The most accurate. Needs a fast computer.", bytes: 574_041_195, installed: false },
  ],
  presets: [
    { id: "openai", label: "OpenAI", base_url: "https://api.openai.com/v1", stt_model: "whisper-1", llm_model: "gpt-4o-mini" },
    { id: "ollama", label: "Ollama, on this computer", base_url: "http://localhost:11434/v1", stt_model: "", llm_model: "llama3.1" },
  ],
  stt: null, llm: { config: { preset: "ollama", base_url: "http://localhost:11434/v1", model: "llama3.1" }, label: "Ollama", has_key: false },
  cloud_email: null, has_ai: true, speech_goes_to: null, sends_text_away: false, shortcut_error: null, can_insert: true, os: "windows", version: "0.1.0",
});

const SAID = "um hi Priya so the release is uh ready for testing I fixed the login timeout and the the export bug could you check it on staging before Friday and let me know if anything looks off thanks";
const EMAIL = "Hi Priya,\n\nThe release is ready for testing. I fixed the login timeout and the export bug.\n\nCould you check it on staging before Friday and let me know if anything looks off?\n\nThanks";
const outcome: Outcome = { transcription_id: "t0", raw_text: SAID, text: EMAIL, subject: "Release ready for testing", mode: "email", language: "en", duration_ms: 14_200, provider: "On this computer", used_ai: true, unsupported: [], shortened: false, transform_error: null, delivery: null, delivered: false };

const row = (id: number, h: number, mode: string, text: string, app: string | null, language = "en"): Transcription => ({
  id: `t${id}`, raw_text: SAID, final_text: text, mode, language, segments: [{ start_ms: 0, end_ms: 4000, text: "Hi Priya, so the release is ready for testing." }, { start_ms: 4200, end_ms: 11_000, text: "I fixed the login timeout and the export bug." }],
  provider: "On this computer", model: "base", word_count: text.split(/\s+/).length, duration_ms: 4000 + text.length * 70, target_app: app, has_audio: false, created_at: ago(h), updated_at: ago(h),
});
let history = [
  row(1, 0.4, "email", "Subject: Release ready for testing\n\n" + EMAIL, "Outlook"),
  row(2, 1.7, "whatsapp", "Running ten minutes late, start without me and I’ll catch up on the notes.", "WhatsApp"),
  row(3, 3.2, "jira_ticket", "Export fails when a report has more than 5,000 rows. The page shows a blank file and no error message.", "Chrome"),
  row(4, 26, "clean", "The new onboarding feels faster, but the second step still asks for too much at once.", "Notepad"),
  row(5, 28, "translate", "Please send the signed documents by this evening, so that we can start the verification tomorrow.", null, "hi"),
  row(6, 51, "tasks", "- [ ] Send the invoice\n- [ ] Book the meeting room\n- [ ] Ask Ravi about the API limits", "VS Code"),
];
let docs: Doc[] = [
  ["Why we are moving the queue to Kafka", "Today every service calls the next one directly. When one of them slows down, all of them do.\n\n## What changes\n\nEach service writes its events to a topic, and reads only what it needs.\n\n- Orders\n- Payments\n- Notifications\n\n## What it costs\n\nWe run three more machines and learn one more tool.", "document", 5],
  ["Design review", "## Summary\n\nThe team agreed on the shorter sign-up flow.\n\n## Decisions\n\n- Remove the phone number step\n- Keep the invite code\n\n## Action items\n\n- [ ] Meera: update the prototype\n- [ ] Arjun: check the analytics events", "meeting", 27],
  ["Notes for the talk", "Start with the story about the support call. Then show the numbers.\n\nPeople speak about three times faster than they type, and they stop editing themselves while they do it.", "document", 74],
  ["Welcome letter", "Dear Ananya,\n\nWelcome to the team. Your first week is about meeting people and reading code, in that order.", "document", 170],
].map(([title, content, kind, h], i) => ({ id: `d${i}`, title: title as string, content: content as string, kind: kind as string, created_at: ago(h as number), updated_at: ago(h as number) }));
let templates = [
  { id: "p1", name: "Deployment status", mode: "professional", instructions: "State what was deployed, to which environment, and what happens next. Use three short sentences." },
  { id: "p2", name: "Daily stand-up", mode: "custom", instructions: "Three headings: Yesterday, Today, Blocked. One bullet for each item I mention." },
  { id: "p3", name: "Pull request description", mode: "custom", instructions: "What changed, why, and how to test it. Keep file names as I say them." },
  { id: "p4", name: "Client follow-up", mode: "email", instructions: "Thank them for the call, list what we agreed, and end with the next step and who does it." },
];
let terms = ["Apex", "CIBIL", "Kafka", "Kubernetes:cooper netties, kuber nets", "Loan origination", "LWC:L W C", "NBFC:N B F C", "Salesforce:sales force", "Spring Boot"].map((t, i) => ({ id: `w${i}`, term: t.split(":")[0]!, aliases: t.split(":")[1]?.split(", ") ?? [] }));

const days = Array.from({ length: 30 }, (_, i) => ({ key: new Date(Date.now() - (29 - i) * 86_400_000).toLocaleDateString("sv"), value: (i % 7 > 4 ? 0.25 : 1) * Math.round(260 + 420 * Math.abs(Math.sin(i * 1.7)) + i * 14) | 0 }));
const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(); d.setMonth(d.getMonth() - (11 - i), 1); return { key: d.toLocaleDateString("sv").slice(0, 7), value: Math.round(2800 + i * 900 + 1900 * Math.abs(Math.sin(i * 2.1))) }; });

const idle: Session = { take: 0, phase: "idle", stage: null, progress: 0, elapsed_ms: 0, target: null, sent_to: null, outcome: null, error: null, can_retry: false };
let session = idle;
const set = (s: Partial<Session>) => ((session = { ...session, ...s }), void emit("session", session));
let clock = 0;
let voice = 0;
/** The level of a sentence with pauses, close to what a real microphone measures. */
const speak = (on: boolean) => {
  clearInterval(voice);
  if (on) voice = window.setInterval(() => {
    const t = performance.now() / 1000;
    const phrase = Math.sin(t * 0.9) + Math.sin(t * 0.37 + 1) > -0.55 ? 1 : 0.04;
    void emit("level", phrase * (0.18 + 0.8 * Math.abs(Math.sin(t * 5.1) * Math.sin(t * 2.3 + 0.6)) * (0.75 + 0.25 * Math.random())));
  }, 33);
};
const start = () => ((clock = performance.now()), speak(true), set({ ...idle, take: session.take + 1, phase: "recording", target: { app: "Outlook", title: "New message" } }));
const finish = () => {
  speak(false);
  set({ phase: "processing", stage: "transcribing", elapsed_ms: performance.now() - clock });
  let p = 0;
  const t = setInterval(() => {
    p += 0.04;
    if (p < 1) return set({ progress: p });
    clearInterval(t);
    set({ stage: "transforming", progress: 0 });
    setTimeout(() => set({ phase: "completed", stage: null, outcome, can_retry: true }), 1500);
  }, 70);
};

const handlers: Record<string, (a: any) => unknown> = {
  bootstrap: boot,
  session_state: () => session,
  save_settings: (a) => (settings = a.settings),
  session_start: start,
  session_stop: finish,
  session_pause: () => (speak(false), set({ phase: "paused", elapsed_ms: performance.now() - clock })),
  session_resume: () => ((clock = performance.now() - session.elapsed_ms), speak(true), set({ phase: "recording" })),
  session_cancel: () => (speak(false), set({ ...idle, take: session.take })),
  session_retry: finish,
  session_insert: () => (document.querySelector("#mail p")?.append(EMAIL), set({ outcome: { ...outcome, delivered: true, delivery: "Inserted into Outlook" } })),
  list_transcriptions: (a) => history.filter((t) => t.final_text.toLowerCase().includes(a.query.toLowerCase())),
  get_transcription: () => history[0],
  update_transcription: () => history[0],
  delete_transcription: (a) => void (history = history.filter((t) => t.id !== a.id)),
  list_documents: (a) => docs.filter((d) => (d.title + d.content).toLowerCase().includes(a.query.toLowerCase())),
  save_document: (a) => {
    const d = { ...a, id: a.id ?? `d${Date.now()}`, created_at: ago(0), updated_at: ago(0) } as Doc;
    docs = [d, ...docs.filter((x) => x.id !== d.id)];
    return d;
  },
  delete_document: (a) => void (docs = docs.filter((d) => d.id !== a.id)),
  list_templates: () => templates,
  save_template: (a) => void (templates = [...templates.filter((t) => t.id !== a.template.id), { ...a.template, id: a.template.id ?? `p${Date.now()}` }]),
  delete_template: (a) => void (templates = templates.filter((t) => t.id !== a.id)),
  list_dictionary: () => terms,
  save_term: (a) => void (terms = [...terms.filter((t) => t.id !== a.id), { id: a.id ?? `w${Date.now()}`, term: a.term, aliases: a.aliases }].sort((x, y) => x.term.localeCompare(y.term))),
  delete_term: (a) => void (terms = terms.filter((t) => t.id !== a.id)),
  list_microphones: () => [{ id: "m1", name: "Headset (USB)", is_default: true }, { id: "m2", name: "Laptop microphone array", is_default: false }],
  mic_test_start: () => speak(true),
  mic_test_stop: () => speak(false),
  analytics: () => ({ words: 48_213, sessions: 612, audio_ms: 19_800_000, minutes_saved_estimate: 875, typing_wpm: 40, languages: [{ key: "en", value: 471 }, { key: "hi", value: 118 }, { key: "te", value: 23 }], modes: [{ key: "clean", value: 262 }, { key: "email", value: 148 }, { key: "whatsapp", value: 91 }, { key: "jira_ticket", value: 64 }, { key: "translate", value: 47 }], daily: days, monthly: months }),
  transform: (a) => new Promise((r) => setTimeout(() => r({ text: a.request.mode === "bullets" ? "- The release is ready for testing.\n- The login timeout is fixed.\n- The export bug is fixed.\n- Please check it on staging before Friday." : "The release is ready for testing. I fixed the login timeout and the export bug. Please check it on staging before Friday, and tell me if anything looks off.", subject: null, provider: "Ollama", model: "llama3.1", used_ai: true, unsupported: [], shortened: false }), 1800)),
};

export function installDemo() {
  mockIPC((cmd, args) => handlers[cmd]?.(args ?? {}), { shouldMockEvents: true });
  Object.assign(window, { demo: { set, start, finish, speak, idle, outcome } });
}
