import type { Database } from "./types";

/**
 * Append only: never edit a released migration, add another one.
 * The SQL runs unchanged on SQLite and PostgreSQL.
 */
const MIGRATIONS: { id: number; statements: string[] }[] = [
  {
    id: 1,
    statements: [
      `CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        title TEXT NOT NULL,
        status TEXT NOT NULL,
        stage TEXT,
        category TEXT,
        intake TEXT NOT NULL,
        brief TEXT,
        council TEXT NOT NULL,
        config TEXT NOT NULL,
        verdict TEXT,
        error TEXT,
        is_demo INTEGER NOT NULL DEFAULT 0,
        starred INTEGER NOT NULL DEFAULT 0,
        lease_id TEXT,
        lease_until BIGINT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        completed_at TEXT
      )`,
      `CREATE INDEX sessions_owner ON sessions (owner_id, updated_at)`,
      `CREATE TABLE events (
        session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
        seq INTEGER NOT NULL,
        type TEXT NOT NULL,
        stage TEXT,
        round INTEGER NOT NULL DEFAULT 0,
        agent_id TEXT,
        payload TEXT NOT NULL,
        created_at TEXT NOT NULL,
        PRIMARY KEY (session_id, seq)
      )`,
      `CREATE TABLE sources (
        session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
        ref TEXT NOT NULL,
        data TEXT NOT NULL,
        PRIMARY KEY (session_id, ref)
      )`,
      `CREATE TABLE research_queries (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX research_queries_session ON research_queries (session_id, created_at)`,
      `CREATE TABLE llm_calls (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
        agent_id TEXT NOT NULL,
        stage TEXT NOT NULL,
        round INTEGER NOT NULL,
        provider TEXT NOT NULL,
        model TEXT NOT NULL,
        served_model TEXT NOT NULL,
        input_tokens INTEGER NOT NULL,
        output_tokens INTEGER NOT NULL,
        cost_usd DOUBLE PRECISION,
        latency_ms INTEGER NOT NULL,
        status TEXT NOT NULL,
        error TEXT,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX llm_calls_session ON llm_calls (session_id)`,
      `CREATE TABLE tasks (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
        position INTEGER NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        priority TEXT NOT NULL,
        owner TEXT NOT NULL,
        status TEXT NOT NULL,
        deadline TEXT,
        depends_on TEXT NOT NULL,
        progress INTEGER NOT NULL,
        external_action INTEGER NOT NULL DEFAULT 0,
        approved_at TEXT,
        success_check TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX tasks_session ON tasks (session_id, position)`,
      `CREATE TABLE deliverables (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX deliverables_session ON deliverables (session_id, created_at)`,
      `CREATE TABLE reports (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
        format TEXT NOT NULL,
        filename TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX reports_session ON reports (session_id, created_at)`,
      `CREATE TABLE custom_agents (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX custom_agents_owner ON custom_agents (owner_id)`,
      `CREATE TABLE templates (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        name TEXT NOT NULL,
        data TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`,
      `CREATE INDEX templates_owner ON templates (owner_id)`,
      `CREATE TABLE settings (
        owner_id TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE TABLE secrets (
        owner_id TEXT NOT NULL,
        name TEXT NOT NULL,
        ciphertext TEXT NOT NULL,
        hint TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (owner_id, name)
      )`,
    ],
  },
];

export async function migrate(db: Database): Promise<void> {
  await db.run("CREATE TABLE IF NOT EXISTS schema_migrations (id INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
  const applied = new Set((await db.all<{ id: number }>("SELECT id FROM schema_migrations")).map((r) => r.id));
  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) continue;
    await db.transaction(async (tx) => {
      // A second server starting at the same moment fails here and changes nothing.
      await tx.run("INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)", [migration.id, new Date().toISOString()]);
      for (const statement of migration.statements) await tx.run(statement);
    });
  }
}
