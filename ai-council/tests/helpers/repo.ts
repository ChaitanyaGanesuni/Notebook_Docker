import { migrate } from "@/database/migrations";
import { Repository } from "@/database/repository";
import { SqliteDatabase } from "@/database/sqlite";
import type { Database } from "@/database/types";

export async function memoryDb(): Promise<Database> {
  const db = new SqliteDatabase(":memory:");
  await migrate(db);
  return db;
}

export async function memoryRepo(owner = "local"): Promise<Repository> {
  return new Repository(await memoryDb(), owner);
}
