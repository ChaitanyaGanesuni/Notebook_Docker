import { Pool, types, type PoolClient } from "pg";
import { type Database, type SqlValue, withoutZeroBytes } from "./types";

// COUNT and SUM come back as BIGINT or NUMERIC, which pg returns as text by default.
types.setTypeParser(20, Number);
types.setTypeParser(1700, Number);

/** Turns `?` placeholders into `$1`, `$2`, leaving quoted text alone. */
export function toPostgresSql(sql: string): string {
  let index = 0;
  return sql.replace(/'(?:[^']|'')*'|\?/g, (token) => (token === "?" ? `$${++index}` : token));
}

export class PostgresDatabase implements Database {
  readonly dialect = "postgres" as const;
  private readonly pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString, max: Number(process.env.DATABASE_POOL_SIZE) || 5 });
    this.pool.on("error", (error) => console.error("Idle database connection failed:", error.message));
  }

  async all<T>(sql: string, params: SqlValue[] = []): Promise<T[]> {
    return (await this.pool.query(toPostgresSql(sql), withoutZeroBytes(params))).rows as T[];
  }

  async get<T>(sql: string, params: SqlValue[] = []): Promise<T | undefined> {
    return (await this.all<T>(sql, params))[0];
  }

  async run(sql: string, params: SqlValue[] = []): Promise<number> {
    return (await this.pool.query(toPostgresSql(sql), withoutZeroBytes(params))).rowCount ?? 0;
  }

  async transaction<T>(work: (db: Database) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const result = await work(this.scoped(client));
      await client.query("COMMIT");
      return result;
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  private scoped(client: PoolClient): Database {
    const db: Database = {
      dialect: "postgres",
      all: async <T>(sql: string, params: SqlValue[] = []) => (await client.query(toPostgresSql(sql), withoutZeroBytes(params))).rows as T[],
      get: async <T>(sql: string, params: SqlValue[] = []) => (await client.query(toPostgresSql(sql), withoutZeroBytes(params))).rows[0] as T | undefined,
      run: async (sql, params = []) => (await client.query(toPostgresSql(sql), withoutZeroBytes(params))).rowCount ?? 0,
      transaction: (work) => work(db),
      close: async () => undefined,
    };
    return db;
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
