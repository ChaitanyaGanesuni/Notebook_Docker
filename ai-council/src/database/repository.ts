import type { AgentDefinition } from "@/agents/types";
import type { CallRecord } from "@/providers/gateway";
import type { FinalVerdict } from "@/voting";
import type { Brief } from "@/orchestration/schemas";
import { newId } from "@/lib/id";
import type {
  CouncilMember,
  Intake,
  ResearchQuery,
  SessionConfig,
  SessionError,
  SessionStatus,
  Source,
  Stage,
  UsageTotals,
} from "@/lib/types";
import type { CouncilEvent, Deliverable, NewEvent, Report, SessionRecord, SessionSummary, Task, Template } from "./records";
import type { Database, Row, SqlValue } from "./types";

const now = () => new Date().toISOString();
const json = <T>(value: SqlValue): T => JSON.parse(value as string) as T;
const maybe = <T>(value: SqlValue): T | null => (value === null ? null : json<T>(value));

const JSON_FIELDS = new Set(["intake", "brief", "council", "config", "verdict", "error"]);
const COLUMNS: Record<keyof SessionPatch, string> = {
  title: "title",
  status: "status",
  stage: "stage",
  category: "category",
  intake: "intake",
  brief: "brief",
  council: "council",
  config: "config",
  verdict: "verdict",
  error: "error",
  starred: "starred",
  completedAt: "completed_at",
};

export interface SessionPatch {
  title?: string;
  status?: SessionStatus;
  stage?: Stage | null;
  category?: string | null;
  intake?: Intake;
  brief?: Brief | null;
  council?: CouncilMember[];
  config?: SessionConfig;
  verdict?: FinalVerdict | null;
  error?: SessionError | null;
  starred?: boolean;
  completedAt?: string | null;
}

/**
 * All persistence for one owner. The owner is fixed when the repository is
 * created and is part of every query, so no route can reach another
 * owner's data by passing a different id.
 */
export class Repository {
  /** Event numbers are handed out one at a time per session. */
  private static readonly writers = new Map<string, Promise<unknown>>();

  constructor(
    private readonly db: Database,
    readonly ownerId: string,
  ) {}

  // Sessions

  async createSession(input: { title: string; intake: Intake; config: SessionConfig; isDemo?: boolean }): Promise<SessionRecord> {
    const id = newId("ses");
    const at = now();
    await this.db.run(
      `INSERT INTO sessions (id, owner_id, title, status, category, intake, council, config, is_demo, created_at, updated_at)
       VALUES (?, ?, ?, 'draft', ?, ?, '[]', ?, ?, ?, ?)`,
      [id, this.ownerId, input.title, input.intake.category && input.intake.category !== "auto" ? input.intake.category : null, JSON.stringify(input.intake), JSON.stringify(input.config), input.isDemo ? 1 : 0, at, at],
    );
    return (await this.session(id))!;
  }

  async session(id: string): Promise<SessionRecord | null> {
    const row = await this.db.get<Row>("SELECT * FROM sessions WHERE id = ? AND owner_id = ?", [id, this.ownerId]);
    return row ? toSession(row) : null;
  }

  async updateSession(id: string, patch: SessionPatch): Promise<void> {
    const entries = Object.entries(patch).filter(([, value]) => value !== undefined) as [keyof SessionPatch, unknown][];
    const sets = entries.map(([key]) => `${COLUMNS[key]} = ?`);
    const values = entries.map(([key, value]): SqlValue => {
      if (value === null) return null;
      if (JSON_FIELDS.has(key)) return JSON.stringify(value);
      if (typeof value === "boolean") return value ? 1 : 0;
      return value as SqlValue;
    });
    await this.db.run(`UPDATE sessions SET ${[...sets, "updated_at = ?"].join(", ")} WHERE id = ? AND owner_id = ?`, [...values, now(), id, this.ownerId]);
  }

  async listSessions(options: { search?: string; status?: "active" | "completed"; starred?: boolean; limit: number; offset?: number }): Promise<{ items: SessionSummary[]; total: number }> {
    const where = ["owner_id = ?"];
    const params: SqlValue[] = [this.ownerId];
    if (options.search) {
      where.push("(LOWER(title) LIKE ? ESCAPE '!' OR LOWER(intake) LIKE ? ESCAPE '!')");
      const like = `%${options.search.toLowerCase().replace(/[!%_]/g, "!$&")}%`;
      params.push(like, like);
    }
    if (options.status === "completed") where.push("status = 'completed'");
    if (options.status === "active") where.push("status <> 'completed'");
    if (options.starred) where.push("starred = 1");
    const clause = where.join(" AND ");
    const rows = await this.db.all<Row>(
      `SELECT s.*, 
         (SELECT COUNT(*) FROM tasks t WHERE t.session_id = s.id) AS task_count,
         (SELECT COALESCE(SUM(t.progress), 0) FROM tasks t WHERE t.session_id = s.id) AS task_progress
       FROM sessions s WHERE ${clause} ORDER BY updated_at DESC LIMIT ? OFFSET ?`,
      [...params, options.limit, options.offset ?? 0],
    );
    const total = await this.db.get<{ n: number }>(`SELECT COUNT(*) AS n FROM sessions WHERE ${clause}`, params);
    return { items: rows.map(toSummary), total: Number(total?.n ?? 0) };
  }

  async deleteSession(id: string): Promise<boolean> {
    return (await this.db.run("DELETE FROM sessions WHERE id = ? AND owner_id = ?", [id, this.ownerId])) > 0;
  }

  async runningSessions(): Promise<string[]> {
    return (await this.db.all<{ id: string }>("SELECT id FROM sessions WHERE owner_id = ? AND status = 'running'", [this.ownerId])).map((r) => r.id);
  }

  async deleteAllSessions(): Promise<number> {
    return this.db.run("DELETE FROM sessions WHERE owner_id = ?", [this.ownerId]);
  }

  /** Deletes finished sessions last touched before the cutoff. Used by the retention setting. */
  async deleteSessionsBefore(cutoff: string): Promise<number> {
    return this.db.run("DELETE FROM sessions WHERE owner_id = ? AND updated_at < ? AND status <> 'running' AND starred = 0", [this.ownerId, cutoff]);
  }

  // Lease: exactly one runner per session, even with several server processes.

  async acquireLease(id: string, leaseId: string, ttlMs: number): Promise<boolean> {
    const at = Date.now();
    const changed = await this.db.run(
      `UPDATE sessions SET lease_id = ?, lease_until = ?
       WHERE id = ? AND owner_id = ? AND (lease_until IS NULL OR lease_until < ? OR lease_id = ?)`,
      [leaseId, at + ttlMs, id, this.ownerId, at, leaseId],
    );
    return changed === 1;
  }

  async releaseLease(id: string, leaseId: string): Promise<void> {
    await this.db.run("UPDATE sessions SET lease_id = NULL, lease_until = NULL WHERE id = ? AND owner_id = ? AND lease_id = ?", [id, this.ownerId, leaseId]);
  }

  // Events: the append-only record of everything that happened in a meeting.

  async appendEvent(sessionId: string, event: NewEvent): Promise<CouncilEvent> {
    const previous = Repository.writers.get(sessionId) ?? Promise.resolve();
    const write = previous.catch(() => undefined).then(async () => {
      const last = await this.db.get<{ seq: number | null }>("SELECT MAX(seq) AS seq FROM events WHERE session_id = ?", [sessionId]);
      const full = { ...event, seq: Number(last?.seq ?? 0) + 1, createdAt: now() } as CouncilEvent;
      await this.db.run(
        "INSERT INTO events (session_id, seq, type, stage, round, agent_id, payload, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        [sessionId, full.seq, full.type, full.stage, full.round, full.agentId, JSON.stringify(full.payload), full.createdAt],
      );
      return full;
    });
    Repository.writers.set(sessionId, write);
    try {
      return await write;
    } finally {
      if (Repository.writers.get(sessionId) === write) Repository.writers.delete(sessionId);
    }
  }

  async events(sessionId: string, afterSeq = 0): Promise<CouncilEvent[]> {
    const rows = await this.db.all<Row>(
      `SELECT e.* FROM events e JOIN sessions s ON s.id = e.session_id
       WHERE e.session_id = ? AND s.owner_id = ? AND e.seq > ? ORDER BY e.seq`,
      [sessionId, this.ownerId, afterSeq],
    );
    return rows.map(
      (r) =>
        ({
          seq: Number(r.seq),
          type: r.type,
          stage: r.stage,
          round: Number(r.round),
          agentId: r.agent_id,
          payload: json(r.payload),
          createdAt: r.created_at,
        }) as CouncilEvent,
    );
  }

  // Research

  async addResearch(sessionId: string, sources: Source[], queries: ResearchQuery[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      for (const source of sources) {
        await tx.run("INSERT INTO sources (session_id, ref, data) VALUES (?, ?, ?)", [sessionId, source.ref, JSON.stringify(source)]);
      }
      for (const query of queries) {
        await tx.run("INSERT INTO research_queries (id, session_id, data, created_at) VALUES (?, ?, ?, ?)", [newId("rq"), sessionId, JSON.stringify(query), query.createdAt]);
      }
    });
  }

  async sources(sessionId: string): Promise<Source[]> {
    const rows = await this.db.all<Row>(
      "SELECT x.data FROM sources x JOIN sessions s ON s.id = x.session_id WHERE x.session_id = ? AND s.owner_id = ?",
      [sessionId, this.ownerId],
    );
    return rows.map((r) => json<Source>(r.data)).sort((a, b) => Number(a.ref.slice(1)) - Number(b.ref.slice(1)));
  }

  async researchQueries(sessionId: string): Promise<ResearchQuery[]> {
    const rows = await this.db.all<Row>(
      "SELECT x.data FROM research_queries x JOIN sessions s ON s.id = x.session_id WHERE x.session_id = ? AND s.owner_id = ? ORDER BY x.created_at",
      [sessionId, this.ownerId],
    );
    return rows.map((r) => json<ResearchQuery>(r.data));
  }

  /** Every search the owner's councils have run, newest first. */
  async researchHistory(limit: number): Promise<(ResearchQuery & { sessionId: string; title: string })[]> {
    const rows = await this.db.all<Row>(
      `SELECT x.data, x.session_id, s.title FROM research_queries x JOIN sessions s ON s.id = x.session_id
       WHERE s.owner_id = ? ORDER BY x.created_at DESC LIMIT ?`,
      [this.ownerId, limit],
    );
    return rows.map((r) => ({ ...json<ResearchQuery>(r.data), sessionId: r.session_id as string, title: r.title as string }));
  }

  // Usage

  async recordCall(record: CallRecord): Promise<void> {
    await this.db.run(
      `INSERT INTO llm_calls (id, session_id, agent_id, stage, round, provider, model, served_model, input_tokens, output_tokens, cost_usd, latency_ms, status, error, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [newId("call"), record.sessionId, record.agentId, record.stage, record.round, record.provider, record.model, record.servedModel, record.inputTokens, record.outputTokens, record.costUsd, record.latencyMs, record.status, record.error, now()],
    );
  }

  async usage(sessionId: string): Promise<UsageTotals> {
    const row = await this.db.get<Row>(
      `SELECT COUNT(*) AS calls,
         SUM(CASE WHEN c.status <> 'ok' THEN 1 ELSE 0 END) AS failed,
         SUM(c.input_tokens) AS input_tokens, SUM(c.output_tokens) AS output_tokens,
         SUM(c.cost_usd) AS cost,
         SUM(CASE WHEN c.cost_usd IS NULL AND c.status <> 'error' THEN 1 ELSE 0 END) AS unpriced
       FROM llm_calls c JOIN sessions s ON s.id = c.session_id WHERE c.session_id = ? AND s.owner_id = ?`,
      [sessionId, this.ownerId],
    );
    const n = (value: SqlValue | undefined) => Number(value ?? 0);
    return {
      calls: n(row?.calls),
      failedCalls: n(row?.failed),
      inputTokens: n(row?.input_tokens),
      outputTokens: n(row?.output_tokens),
      costUsd: n(row?.cost),
      unpricedCalls: n(row?.unpriced),
    };
  }

  // Tasks

  async tasks(sessionId: string): Promise<Task[]> {
    const rows = await this.db.all<Row>(
      "SELECT t.* FROM tasks t JOIN sessions s ON s.id = t.session_id WHERE t.session_id = ? AND s.owner_id = ? ORDER BY t.position, t.created_at",
      [sessionId, this.ownerId],
    );
    return rows.map(toTask);
  }

  async replaceTasks(sessionId: string, tasks: Task[]): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx.run("DELETE FROM tasks WHERE session_id = ?", [sessionId]);
      for (const task of tasks) await insertTask(tx, sessionId, task);
    });
  }

  async addTask(sessionId: string, task: Task): Promise<void> {
    await insertTask(this.db, sessionId, task);
  }

  async updateTask(sessionId: string, task: Task): Promise<void> {
    await this.db.run(
      `UPDATE tasks SET name = ?, description = ?, priority = ?, owner = ?, status = ?, deadline = ?, depends_on = ?, progress = ?, external_action = ?, approved_at = ?, success_check = ?, updated_at = ?
       WHERE id = ? AND session_id = ?`,
      [task.name, task.description, task.priority, task.owner, task.status, task.deadline, JSON.stringify(task.dependsOn), task.progress, task.externalAction ? 1 : 0, task.approvedAt, task.successCheck, now(), task.id, sessionId],
    );
  }

  /** Deletes a task and removes it from the dependencies of the tasks that waited on it. */
  async deleteTask(sessionId: string, taskId: string): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const removed = await tx.run("DELETE FROM tasks WHERE id = ? AND session_id = ?", [taskId, sessionId]);
      for (const row of await tx.all<Row>("SELECT id, depends_on FROM tasks WHERE session_id = ?", [sessionId])) {
        const deps = json<string[]>(row.depends_on);
        if (deps.includes(taskId)) {
          await tx.run("UPDATE tasks SET depends_on = ? WHERE id = ?", [JSON.stringify(deps.filter((d) => d !== taskId)), row.id]);
        }
      }
      return removed > 0;
    });
  }

  // Deliverables and reports

  async addDeliverable(sessionId: string, input: Omit<Deliverable, "id" | "sessionId" | "createdAt">): Promise<Deliverable> {
    const deliverable = { ...input, id: newId("dlv"), sessionId, createdAt: now() } as Deliverable;
    await this.db.run("INSERT INTO deliverables (id, session_id, type, title, content, created_at) VALUES (?, ?, ?, ?, ?, ?)", [
      deliverable.id, sessionId, deliverable.type, deliverable.title, JSON.stringify(deliverable.content), deliverable.createdAt,
    ]);
    return deliverable;
  }

  async deliverables(sessionId: string): Promise<Deliverable[]> {
    const rows = await this.db.all<Row>(
      "SELECT d.* FROM deliverables d JOIN sessions s ON s.id = d.session_id WHERE d.session_id = ? AND s.owner_id = ? ORDER BY d.created_at",
      [sessionId, this.ownerId],
    );
    return rows.map((r) => ({ id: r.id, sessionId: r.session_id, type: r.type, title: r.title, content: json(r.content), createdAt: r.created_at }) as Deliverable);
  }

  async deleteDeliverable(sessionId: string, id: string): Promise<boolean> {
    return (await this.db.run("DELETE FROM deliverables WHERE id = ? AND session_id = ?", [id, sessionId])) > 0;
  }

  async addReport(sessionId: string, format: Report["format"], filename: string): Promise<void> {
    // Re-exporting the same file refreshes its date instead of piling up copies.
    await this.db.run("DELETE FROM reports WHERE session_id = ? AND filename = ?", [sessionId, filename]);
    await this.db.run("INSERT INTO reports (id, session_id, format, filename, created_at) VALUES (?, ?, ?, ?, ?)", [newId("rep"), sessionId, format, filename, now()]);
  }

  async reports(limit: number): Promise<Report[]> {
    const rows = await this.db.all<Row>(
      "SELECT r.*, s.title AS session_title FROM reports r JOIN sessions s ON s.id = r.session_id WHERE s.owner_id = ? ORDER BY r.created_at DESC LIMIT ?",
      [this.ownerId, limit],
    );
    return rows.map((r) => ({ id: r.id, sessionId: r.session_id, sessionTitle: r.session_title, format: r.format, filename: r.filename, createdAt: r.created_at }) as Report);
  }

  // Custom agents, templates, settings, secrets

  async customAgents(): Promise<AgentDefinition[]> {
    const rows = await this.db.all<Row>("SELECT id, data FROM custom_agents WHERE owner_id = ? ORDER BY created_at", [this.ownerId]);
    // Experts saved before seats and voices existed get the values a new one would have.
    return rows.map((r) => ({ seat: r.id, person: null, voice: null, ...json<Partial<AgentDefinition>>(r.data) }) as AgentDefinition);
  }

  async saveCustomAgent(agent: AgentDefinition): Promise<void> {
    const changed = await this.db.run("UPDATE custom_agents SET data = ? WHERE id = ? AND owner_id = ?", [JSON.stringify(agent), agent.id, this.ownerId]);
    if (changed === 0) {
      await this.db.run("INSERT INTO custom_agents (id, owner_id, data, created_at) VALUES (?, ?, ?, ?)", [agent.id, this.ownerId, JSON.stringify(agent), now()]);
    }
  }

  /** True when any saved session, finished or not, has this agent on its council. */
  async isAgentUsed(agentId: string): Promise<boolean> {
    const row = await this.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM sessions WHERE owner_id = ? AND council LIKE ?", [this.ownerId, `%"${agentId}"%`]);
    return Number(row?.n ?? 0) > 0;
  }

  async deleteCustomAgent(id: string): Promise<boolean> {
    return (await this.db.run("DELETE FROM custom_agents WHERE id = ? AND owner_id = ?", [id, this.ownerId])) > 0;
  }

  async templates(): Promise<Template[]> {
    const rows = await this.db.all<Row>("SELECT * FROM templates WHERE owner_id = ? ORDER BY created_at DESC", [this.ownerId]);
    return rows.map((r) => ({ id: r.id as string, name: r.name as string, createdAt: r.created_at as string, ...json<Omit<Template, "id" | "name" | "createdAt">>(r.data) }));
  }

  async addTemplate(name: string, data: Omit<Template, "id" | "name" | "createdAt">): Promise<Template> {
    const template: Template = { id: newId("tpl"), name, createdAt: now(), ...data };
    await this.db.run("INSERT INTO templates (id, owner_id, name, data, created_at) VALUES (?, ?, ?, ?, ?)", [template.id, this.ownerId, name, JSON.stringify(data), template.createdAt]);
    return template;
  }

  async deleteTemplate(id: string): Promise<boolean> {
    return (await this.db.run("DELETE FROM templates WHERE id = ? AND owner_id = ?", [id, this.ownerId])) > 0;
  }

  async rawSettings(): Promise<unknown> {
    const row = await this.db.get<Row>("SELECT data FROM settings WHERE owner_id = ?", [this.ownerId]);
    return row ? json(row.data) : null;
  }

  async saveSettings(data: unknown): Promise<void> {
    await this.db.run(
      `INSERT INTO settings (owner_id, data, updated_at) VALUES (?, ?, ?)
       ON CONFLICT (owner_id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      [this.ownerId, JSON.stringify(data), now()],
    );
  }

  async secret(name: string): Promise<{ ciphertext: string; hint: string } | null> {
    const row = await this.db.get<Row>("SELECT ciphertext, hint FROM secrets WHERE owner_id = ? AND name = ?", [this.ownerId, name]);
    return row ? { ciphertext: row.ciphertext as string, hint: row.hint as string } : null;
  }

  async saveSecret(name: string, ciphertext: string, hint: string): Promise<void> {
    await this.db.run(
      `INSERT INTO secrets (owner_id, name, ciphertext, hint, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (owner_id, name) DO UPDATE SET ciphertext = excluded.ciphertext, hint = excluded.hint, updated_at = excluded.updated_at`,
      [this.ownerId, name, ciphertext, hint, now()],
    );
  }

  async deleteSecret(name: string): Promise<boolean> {
    return (await this.db.run("DELETE FROM secrets WHERE owner_id = ? AND name = ?", [this.ownerId, name])) > 0;
  }

  // Backup. Secrets are left out on purpose: a backup file must be safe to store.

  private static readonly SESSION_TABLES = ["events", "sources", "research_queries", "llm_calls", "tasks", "deliverables", "reports"] as const;
  private static readonly OWNED_TABLES = ["custom_agents", "templates"] as const;

  async exportAll(): Promise<BackupFile> {
    const tables: Record<string, Row[]> = {
      sessions: await this.db.all<Row>("SELECT * FROM sessions WHERE owner_id = ?", [this.ownerId]),
    };
    for (const table of Repository.SESSION_TABLES) {
      tables[table] = await this.db.all<Row>(`SELECT x.* FROM ${table} x JOIN sessions s ON s.id = x.session_id WHERE s.owner_id = ?`, [this.ownerId]);
    }
    for (const table of Repository.OWNED_TABLES) {
      tables[table] = await this.db.all<Row>(`SELECT * FROM ${table} WHERE owner_id = ?`, [this.ownerId]);
    }
    return { format: "ai-council-backup", version: 1, exportedAt: now(), settings: await this.rawSettings(), tables };
  }

  /** Adds everything in the backup that is not already here. Existing records are never overwritten. */
  async importAll(backup: BackupFile): Promise<{ sessions: number; skipped: number }> {
    return this.db.transaction(async (tx) => {
      const known = new Set((await tx.all<{ id: string }>("SELECT id FROM sessions")).map((r) => r.id));
      const incoming = (backup.tables.sessions ?? []).filter((r) => typeof r.id === "string" && !known.has(r.id));
      const ids = new Set(incoming.map((r) => r.id));
      for (const row of incoming) {
        const status = row.status === "running" ? "interrupted" : row.status;
        await insertRow(tx, "sessions", { ...row, owner_id: this.ownerId, status, lease_id: null, lease_until: null });
      }
      for (const table of Repository.SESSION_TABLES) {
        for (const row of backup.tables[table] ?? []) if (ids.has(row.session_id)) await insertRow(tx, table, row);
      }
      for (const table of Repository.OWNED_TABLES) {
        const existing = new Set((await tx.all<{ id: string }>(`SELECT id FROM ${table}`)).map((r) => r.id));
        for (const row of backup.tables[table] ?? []) if (!existing.has(row.id as string)) await insertRow(tx, table, { ...row, owner_id: this.ownerId });
      }
      return { sessions: incoming.length, skipped: (backup.tables.sessions ?? []).length - incoming.length };
    });
  }
}

export interface BackupFile {
  format: "ai-council-backup";
  version: 1;
  exportedAt: string;
  settings: unknown;
  tables: Record<string, Row[]>;
}

async function insertRow(db: Database, table: string, row: Row): Promise<void> {
  const columns = Object.keys(row);
  // Column names come from a file, so only plain identifiers may reach the SQL text.
  if (columns.some((c) => !/^[a-z_]+$/.test(c))) throw new Error(`The backup has an invalid column in ${table}.`);
  await db.run(`INSERT INTO ${table} (${columns.join(", ")}) VALUES (${columns.map(() => "?").join(", ")})`, columns.map((c) => row[c]));
}

async function insertTask(db: Database, sessionId: string, task: Task): Promise<void> {
  await db.run(
    `INSERT INTO tasks (id, session_id, position, name, description, priority, owner, status, deadline, depends_on, progress, external_action, approved_at, success_check, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [task.id, sessionId, task.position, task.name, task.description, task.priority, task.owner, task.status, task.deadline, JSON.stringify(task.dependsOn), task.progress, task.externalAction ? 1 : 0, task.approvedAt, task.successCheck, now(), now()],
  );
}

function toSession(r: Row): SessionRecord {
  return {
    id: r.id as string,
    title: r.title as string,
    status: r.status as SessionStatus,
    stage: r.stage as Stage | null,
    category: r.category as string | null,
    intake: json<Intake>(r.intake),
    brief: maybe<Brief>(r.brief),
    council: json<CouncilMember[]>(r.council),
    config: json<SessionConfig>(r.config),
    verdict: maybe<FinalVerdict>(r.verdict),
    error: maybe<SessionError>(r.error),
    isDemo: Number(r.is_demo) === 1,
    starred: Number(r.starred) === 1,
    leaseUntil: r.lease_until === null ? null : Number(r.lease_until),
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
    completedAt: r.completed_at as string | null,
  };
}

function toSummary(r: Row): SessionSummary {
  const verdict = maybe<FinalVerdict>(r.verdict);
  const tasks = Number(r.task_count);
  return {
    id: r.id as string,
    title: r.title as string,
    status: r.status as SessionStatus,
    stage: r.stage as Stage | null,
    category: r.category as string | null,
    outcome: verdict?.outcome ?? null,
    headline: verdict?.headline ?? null,
    members: json<CouncilMember[]>(r.council).map((m) => m.agentId),
    isDemo: Number(r.is_demo) === 1,
    starred: Number(r.starred) === 1,
    taskCount: tasks,
    taskProgress: tasks ? Math.round(Number(r.task_progress) / tasks) : null,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}

function toTask(r: Row): Task {
  return {
    id: r.id as string,
    position: Number(r.position),
    name: r.name as string,
    description: r.description as string,
    priority: r.priority as Task["priority"],
    owner: r.owner as string,
    status: r.status as Task["status"],
    deadline: r.deadline as string | null,
    dependsOn: json<string[]>(r.depends_on),
    progress: Number(r.progress),
    externalAction: Number(r.external_action) === 1,
    approvedAt: r.approved_at as string | null,
    successCheck: r.success_check as string,
  };
}
