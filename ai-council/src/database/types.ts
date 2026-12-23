export type SqlValue = string | number | null;
export type Row = Record<string, SqlValue>;

/** Pasted text can hold zero bytes. PostgreSQL refuses them and SQLite cuts the text there. */
export const withoutZeroBytes = (params: SqlValue[]): SqlValue[] => params.map((p) => (typeof p === "string" ? p.replaceAll("\0", "") : p));

/**
 * The small SQL surface the app relies on. Statements use `?` placeholders and
 * only syntax that SQLite and PostgreSQL share, so either can sit underneath.
 */
export interface Database {
  readonly dialect: "sqlite" | "postgres";
  all<T = Row>(sql: string, params?: SqlValue[]): Promise<T[]>;
  get<T = Row>(sql: string, params?: SqlValue[]): Promise<T | undefined>;
  run(sql: string, params?: SqlValue[]): Promise<number>;
  /** Runs `work` atomically: everything is saved, or nothing is. */
  transaction<T>(work: (db: Database) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}
