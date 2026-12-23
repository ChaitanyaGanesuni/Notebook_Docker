import { chmodSync, mkdirSync } from "node:fs";
import path from "node:path";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import { type Database, type SqlValue, withoutZeroBytes } from "./types";

/** SQLite through Node's built-in driver, so there is nothing to compile on any device. */
export class SqliteDatabase implements Database {
  readonly dialect = "sqlite" as const;
  private readonly db: DatabaseSync;
  private readonly statements = new Map<string, StatementSync>();
  /** Settles when the open transaction ends. Other callers wait for it. */
  private lock: Promise<void> = Promise.resolve();

  constructor(file: string) {
    if (file !== ":memory:") mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    this.db = new DatabaseSync(file);
    this.db.exec("PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
    if (file !== ":memory:") {
      try {
        chmodSync(file, 0o600);
      } catch {
        // Some Android and network filesystems do not support permissions.
      }
    }
  }

  private prepare(sql: string): StatementSync {
    let statement = this.statements.get(sql);
    if (!statement) {
      statement = this.db.prepare(sql);
      this.statements.set(sql, statement);
    }
    return statement;
  }

  private readonly direct: Database = {
    dialect: "sqlite",
    all: async <T>(sql: string, params: SqlValue[] = []) => this.prepare(sql).all(...withoutZeroBytes(params)).map((r) => ({ ...r })) as T[],
    get: async <T>(sql: string, params: SqlValue[] = []) => {
      const row = this.prepare(sql).get(...withoutZeroBytes(params));
      return row ? ({ ...row } as T) : undefined;
    },
    run: async (sql, params = []) => Number(this.prepare(sql).run(...withoutZeroBytes(params)).changes),
    transaction: (work) => work(this.direct),
    close: () => this.close(),
  };

  async all<T>(sql: string, params?: SqlValue[]): Promise<T[]> {
    await this.lock;
    return this.direct.all<T>(sql, params);
  }

  async get<T>(sql: string, params?: SqlValue[]): Promise<T | undefined> {
    await this.lock;
    return this.direct.get<T>(sql, params);
  }

  async run(sql: string, params?: SqlValue[]): Promise<number> {
    await this.lock;
    return this.direct.run(sql, params);
  }

  async transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
    const previous = this.lock;
    let release!: () => void;
    this.lock = new Promise((resolve) => (release = resolve));
    await previous;
    try {
      this.db.exec("BEGIN IMMEDIATE");
      try {
        const result = await work(this.direct);
        this.db.exec("COMMIT");
        return result;
      } catch (error) {
        this.db.exec("ROLLBACK");
        throw error;
      }
    } finally {
      release();
    }
  }

  async close(): Promise<void> {
    this.statements.clear();
    this.db.close();
  }
}
