import type { CloudUsage, Theme } from "@voiceflow/ui";

export interface Me {
  id: string;
  email: string;
  created_at: string;
}
export interface Doc {
  id: string;
  title: string;
  content: string;
  kind: string;
  created_at: string;
  updated_at: string;
}
export interface Transcript {
  id: string;
  raw_text: string;
  final_text: string;
  mode: string;
  language: string | null;
  provider: string;
  model: string;
  word_count: number;
  duration_ms: number;
  target_app: string | null;
  created_at: string;
}
export interface Workspace {
  id: string;
  name: string;
  role: "owner" | "admin" | "member";
  accepted: boolean;
}
export interface Member {
  user_id: string;
  email: string;
  role: Workspace["role"];
  accepted: boolean;
}
export interface Template {
  id: string;
  name: string;
  mode: string;
  instructions: string;
}
export type TemplateDraft = Omit<Template, "id">;
export interface MemberUsage {
  email: string;
  transcription_minutes: number;
  transformations: number;
}
export interface Activity {
  action: string;
  detail: string | null;
  created_at: string;
}
export interface Health {
  registration_open: boolean;
}

export class ApiError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** Kept only in memory. The longer lasting token is in a cookie that scripts cannot read. */
let access: string | null = null;
let renewing: Promise<boolean> | null = null;
let ended = () => {};
export const onSessionEnd = (f: () => void) => void (ended = f);

async function send(method: string, path: string, body?: unknown): Promise<Response> {
  try {
    return await fetch(`/api/v1${path}`, {
      method,
      credentials: "same-origin",
      headers: { "X-VoiceFlow-Client": "web", ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...(access ? { Authorization: `Bearer ${access}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("offline", "VoiceFlow Cloud can’t be reached. Check your connection and try again.");
  }
}

async function read<T>(r: Response): Promise<T> {
  if (r.status === 204) return undefined as T;
  const data = await r.json().catch(() => null);
  if (r.ok && data !== null) return data as T;
  throw new ApiError(data?.error?.code ?? "server_error", data?.error?.message ?? "VoiceFlow Cloud had a problem. Try again in a moment.");
}

/** Gets a new access token. Several requests at once share one renewal. */
function renew(): Promise<boolean> {
  renewing ??= send("POST", "/auth/refresh", {})
    .then(async (r) => {
      if (r.status === 401) return (access = null), false;
      access = (await read<{ access_token: string }>(r)).access_token;
      return true;
    })
    .finally(() => (renewing = null));
  return renewing;
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  if (!access && !(await renew())) return ended(), Promise.reject(new ApiError("not_authenticated", "Sign in to continue."));
  let r = await send(method, path, body);
  if (r.status === 401 && (await renew())) r = await send(method, path, body);
  if (r.status === 401) {
    access = null;
    ended();
  }
  return read<T>(r);
}

const enter = async (path: string, body: unknown) => void (access = (await read<{ access_token: string }>(await send("POST", path, body))).access_token);
const get = <T>(path: string) => call<T>("GET", path);
const q = (o: Record<string, string>) => `?${new URLSearchParams(Object.fromEntries(Object.entries(o).filter(([, v]) => v)))}`;

export const api = {
  health: async () => read<Health>(await send("GET", "/health")),
  /** Continues an earlier session, if there is one. */
  resume: async () => ((await renew()) ? get<Me>("/auth/me") : null),
  signIn: (email: string, password: string) => enter("/auth/login", { email, password }),
  register: (email: string, password: string) => enter("/auth/register", { email, password }),
  signOut: async () => {
    await read(await send("POST", "/auth/logout", {}));
    access = null;
  },
  me: () => get<Me>("/auth/me"),
  changePassword: async (current_password: string, new_password: string) => void (access = (await call<{ access_token: string }>("PUT", "/auth/password", { current_password, new_password })).access_token),
  deleteAccount: async (password: string) => {
    await call("POST", "/account/delete", { password });
    access = null;
  },
  activity: () => get<Activity[]>("/account/activity"),
  settings: () => get<{ theme: Theme }>("/settings"),
  saveSettings: (s: { theme: Theme }) => call("PUT", "/settings", s),

  documents: (query: string) => get<Doc[]>(`/documents${q({ query })}`),
  createDocument: (d: { title: string; content: string }) => call<Doc>("POST", "/documents", d),
  saveDocument: (id: string, d: { title: string; content: string }) => call<Doc>("PUT", `/documents/${id}`, d),
  deleteDocument: (id: string) => call<void>("DELETE", `/documents/${id}`),

  transcripts: (query: string, before: string) => get<Transcript[]>(`/transcriptions${q({ query, before, limit: "50" })}`),
  deleteTranscript: (id: string) => call<void>("DELETE", `/transcriptions/${id}`),

  usage: () => get<CloudUsage>("/usage"),
  checkout: (plan: string) => call<{ url: string }>("POST", "/subscription/checkout", { plan }),

  workspaces: () => get<Workspace[]>("/workspaces"),
  createWorkspace: (name: string) => call<Workspace>("POST", "/workspaces", { name }),
  deleteWorkspace: (w: string) => call<void>("DELETE", `/workspaces/${w}`),
  acceptInvite: (w: string) => call<void>("POST", `/workspaces/${w}/accept`),
  members: (w: string) => get<Member[]>(`/workspaces/${w}/members`),
  invite: (w: string, email: string, role: string) => call<Member>("POST", `/workspaces/${w}/members`, { email, role }),
  setRole: (w: string, user: string, role: string) => call<Member>("PUT", `/workspaces/${w}/members/${user}`, { role }),
  removeMember: (w: string, user: string) => call<void>("DELETE", `/workspaces/${w}/members/${user}`),
  teamUsage: (w: string) => get<MemberUsage[]>(`/workspaces/${w}/usage`),
  templates: (w: string) => get<Template[]>(`/workspaces/${w}/templates`),
  addTemplate: (w: string, t: TemplateDraft) => call<Template>("POST", `/workspaces/${w}/templates`, t),
  editTemplate: (w: string, id: string, t: TemplateDraft) => call<Template>("PUT", `/workspaces/${w}/templates/${id}`, t),
  deleteTemplate: (w: string, id: string) => call<void>("DELETE", `/workspaces/${w}/templates/${id}`),
  copyTemplate: (w: string, id: string) => call<Template>("POST", `/workspaces/${w}/templates/${id}/copy`),
};
