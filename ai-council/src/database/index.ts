import path from "node:path";
import { dataDir } from "@/security/secrets";
import { migrate } from "./migrations";
import type { Database } from "./types";

const shared = globalThis as unknown as { __councilDb?: Promise<Database> };

async function open(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  let db: Database;
  if (url && /^postgres(ql)?:\/\//.test(url)) {
    const { PostgresDatabase } = await import("./postgres");
    db = new PostgresDatabase(url);
  } else {
    const { SqliteDatabase } = await import("./sqlite");
    db = new SqliteDatabase(path.join(dataDir(), "council.db"));
  }
  await migrate(db);
  return db;
}

/** One connection per server process, opened and migrated on first use. */
export function database(): Promise<Database> {
  shared.__councilDb ??= open().catch((error) => {
    shared.__councilDb = undefined;
    throw error;
  });
  return shared.__councilDb;
}
