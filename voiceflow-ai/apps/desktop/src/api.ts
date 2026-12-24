import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

/* These types mirror the Rust structs in crates/vf-core and src-tauri/src/commands.rs. */

export interface AppError {
  code: string;
  message: string;
  transient: boolean;
}

export type Phase = "idle" | "recording" | "paused" | "processing" | "completed" | "error";

export interface Outcome {
  transcription_id: string | null;
  raw_text: string;
  text: string;
  subject: string | null;
  mode: string;
  language: string | null;
  duration_ms: number;
  provider: string;
  used_ai: boolean;
  unsupported: string[];
  transform_error: AppError | null;
  delivery: string | null;
  delivered: boolean;
}

export interface Session {
  take: number;
  phase: Phase;
  stage: "transcribing" | "transforming" | "inserting" | null;
  progress: number;
  elapsed_ms: number;
  target: { app: string; title: string } | null;
  sent_to: string | null;
  outcome: Outcome | null;
  error: AppError | null;
  can_retry: boolean;
}

export interface Settings {
  onboarded: boolean;
  theme: "paper" | "dark" | "system";
  shortcut: string;
  insert_mode: "preview" | "auto";
  insert_method: "paste" | "type" | "copy";
  restore_clipboard: boolean;
  microphone_id: string | null;
  input_language: string;
  mode: string;
  tone: string;
  length: string;
  target_language: string;
  custom_instructions: string;
  template_id: string | null;
  stt_source: "local" | "api" | "cloud";
  llm_source: "none" | "api" | "cloud";
  local_model: string;
  max_recording_minutes: number;
  save_history: boolean;
  keep_audio_days: number;
  keep_history_days: number;
  typing_wpm: number;
  launch_at_login: boolean;
  cloud_url: string;
  sync_enabled: boolean;
  sync_transcripts: boolean;
  sync_cursor: string | null;
  widget_at_rest: boolean;
  widget_position: [number, number] | null;
}

export interface Choice {
  id: string;
  label: string;
}

export interface Mode extends Choice {
  /** Completes the sentence “Speak, and get …”. */
  phrase: string;
  group: string;
  description: string;
  needs_ai: boolean;
  format: "text" | "markdown" | "email";
  translates: boolean;
  needs_instructions: boolean;
}

export interface Catalog {
  missing_marker: string;
  tones: Choice[];
  lengths: Choice[];
  languages: (Choice & { native: string })[];
  modes: Mode[];
}

export interface ProviderConfig {
  preset: string;
  base_url: string;
  model: string;
}

export interface ProviderStatus {
  config: ProviderConfig;
  label: string;
  has_key: boolean;
}

export interface SpeechModel {
  id: string;
  label: string;
  note: string;
  bytes: number;
  installed: boolean;
}

export interface Preset {
  id: string;
  label: string;
  base_url: string;
  stt_model: string;
  llm_model: string;
}

export interface Bootstrap {
  settings: Settings;
  catalog: Catalog;
  models: SpeechModel[];
  presets: Preset[];
  stt: ProviderStatus | null;
  llm: ProviderStatus | null;
  cloud_email: string | null;
  has_ai: boolean;
  speech_goes_to: string | null;
  sends_text_away: boolean;
  shortcut_error: string | null;
  can_insert: boolean;
  os: string;
  version: string;
}

export interface Segment {
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface Transcription {
  id: string;
  raw_text: string;
  final_text: string;
  mode: string;
  language: string | null;
  segments: Segment[];
  provider: string;
  model: string;
  word_count: number;
  duration_ms: number;
  target_app: string | null;
  has_audio: boolean;
  created_at: string;
  updated_at: string;
}

export interface Doc {
  id: string;
  title: string;
  content: string;
  kind: string;
  created_at: string;
  updated_at: string;
}

export interface Template {
  id: string;
  name: string;
  mode: string;
  instructions: string;
}

export interface Term {
  id: string;
  term: string;
  aliases: string[];
}

interface Count {
  key: string;
  value: number;
}

export interface Analytics {
  words: number;
  sessions: number;
  audio_ms: number;
  minutes_saved_estimate: number;
  typing_wpm: number;
  languages: Count[];
  modes: Count[];
  daily: Count[];
  monthly: Count[];
}

export interface PlanInfo {
  id: string;
  name: string;
  /** `null` means no limit. */
  limits: { transcription_minutes: number | null; transformations: number | null };
  /** Set only when the server has a payment provider. */
  price: string | null;
}

export interface CloudUsage {
  plan: string;
  status: string;
  period_start: string;
  period_end: string;
  used: { transcription_minutes: number; transformations: number };
  plans: PlanInfo[];
  payments_available: boolean;
}

export interface TransformRequest {
  mode: string;
  text: string;
  tone?: string | null;
  length?: string | null;
  target_language?: string | null;
  instructions?: string | null;
}

export interface TransformOutput {
  text: string;
  subject: string | null;
  provider: string;
  model: string;
  used_ai: boolean;
  unsupported: string[];
}

export interface Microphone {
  id: string;
  name: string;
  is_default: boolean;
}

type ProviderKind = "stt" | "llm";

export function toError(e: unknown): AppError {
  if (e && typeof e === "object" && "code" in e && "message" in e) return e as AppError;
  return { code: "unexpected", message: typeof e === "string" ? e : e instanceof Error ? e.message : "Something went wrong.", transient: false };
}

export const api = {
  bootstrap: () => invoke<Bootstrap>("bootstrap"),
  saveSettings: (settings: Settings) => invoke<Settings>("save_settings", { settings }),
  microphones: () => invoke<Microphone[]>("list_microphones"),
  micTestStart: (deviceId: string | null) => invoke<void>("mic_test_start", { deviceId }),
  micTestStop: () => invoke<void>("mic_test_stop"),

  session: () => invoke<Session>("session_state"),
  start: (o: { meeting?: boolean; consent?: boolean; fromWidget?: boolean } = {}) =>
    invoke<void>("session_start", { meeting: o.meeting ?? false, consent: o.consent ?? false, fromWidget: o.fromWidget ?? false }),
  stop: () => invoke<void>("session_stop"),
  pause: () => invoke<void>("session_pause"),
  resume: () => invoke<void>("session_resume"),
  cancel: () => invoke<void>("session_cancel"),
  retry: (onDevice = false) => invoke<void>("session_retry", { onDevice }),
  insert: () => invoke<void>("session_insert"),
  copyResult: () => invoke<void>("session_copy"),
  copy: (text: string) => invoke<void>("copy_text", { text }),

  transcribeFile: (path: string, meeting: boolean, consent: boolean) => invoke<Transcription>("transcribe_file", { path, meeting, consent }),
  cancelFile: () => invoke<void>("cancel_file"),
  transform: (request: TransformRequest, transcriptionId: string | null = null) => invoke<TransformOutput>("transform", { request, transcriptionId }),

  saveProvider: (kind: ProviderKind, config: ProviderConfig, apiKey: string | null) => invoke<void>("save_provider", { kind, config, apiKey }),
  removeProvider: (kind: ProviderKind) => invoke<void>("remove_provider", { kind }),
  testProvider: (kind: ProviderKind, config: ProviderConfig, apiKey: string | null) => invoke<string[]>("test_provider", { kind, config, apiKey }),
  downloadModel: (id: string) => invoke<void>("download_model", { id }),
  cancelDownload: () => invoke<void>("cancel_download"),
  deleteModel: (id: string) => invoke<void>("delete_model", { id }),

  transcriptions: (query: string, offset: number) => invoke<Transcription[]>("list_transcriptions", { query, offset }),
  transcription: (id: string) => invoke<Transcription>("get_transcription", { id }),
  updateTranscription: (id: string, text: string, mode: string) => invoke<Transcription>("update_transcription", { id, text, mode }),
  deleteTranscription: (id: string) => invoke<void>("delete_transcription", { id }),
  exportHistory: (path: string) => invoke<number>("export_history", { path }),

  documents: (query: string) => invoke<Doc[]>("list_documents", { query }),
  saveDocument: (d: { id: string | null; title: string; content: string; kind: string }) => invoke<Doc>("save_document", d),
  deleteDocument: (id: string) => invoke<void>("delete_document", { id }),
  exportDocument: (path: string, title: string, content: string) => invoke<void>("export_document", { path, title, content }),

  templates: () => invoke<Template[]>("list_templates"),
  saveTemplate: (template: Omit<Template, "id"> & { id: string | null }) => invoke<void>("save_template", { template }),
  deleteTemplate: (id: string) => invoke<void>("delete_template", { id }),

  terms: () => invoke<Term[]>("list_dictionary"),
  saveTerm: (id: string | null, term: string, aliases: string[]) => invoke<void>("save_term", { id, term, aliases }),
  deleteTerm: (id: string) => invoke<void>("delete_term", { id }),

  analytics: () => invoke<Analytics>("analytics"),

  signIn: (url: string, email: string, password: string, register: boolean) => invoke<void>("cloud_sign_in", { url, email, password, register }),
  signOut: () => invoke<void>("cloud_sign_out"),
  cloudUsage: () => invoke<CloudUsage>("cloud_usage"),
  sync: () => invoke<number>("cloud_sync"),
  eraseEverything: () => invoke<void>("erase_everything"),

  showMain: () => invoke<void>("show_main"),
  tintFrame: (dark: boolean) => invoke<void>("tint_frame", { dark }),
  resizeWidget: (width: number, height: number) => invoke<void>("resize_widget", { width, height }),
};

/** Subscribes to a Rust event. Returns an unsubscribe function that is safe to call at once. */
export function on<T>(event: string, cb: (payload: T) => void): () => void {
  const off = listen<T>(event, (e) => cb(e.payload));
  return () => void off.then((f) => f());
}

export const levels = { subscribe: (cb: (l: number) => void) => on<number>("level", cb) };
