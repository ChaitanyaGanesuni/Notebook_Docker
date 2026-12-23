import { z } from "zod";
import type { BackupFile } from "@/database/repository";
import { readSettings } from "@/lib/settings";
import { ApiError, readBody, route } from "@/server/http";

const cell = z.union([z.string(), z.number(), z.null()]);
const backupSchema = z.object({
  format: z.literal("ai-council-backup", "This is not an AI Council backup file."),
  version: z.literal(1, "This backup was made by a newer version of AI Council."),
  exportedAt: z.string(),
  settings: z.unknown(),
  tables: z.record(z.string(), z.array(z.record(z.string(), cell))),
});

/** Everything this owner has saved, except API keys. */
export const GET = route(
  async ({ repo }) => {
    const file = JSON.stringify(await repo.exportAll());
    return new Response(file, {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="ai-council-backup-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  },
  { perMinute: 5 },
);

/** Adds what is missing. Never overwrites a session that is already here. */
export const POST = route(
  async ({ request, repo }) => {
    const backup = (await readBody(request, backupSchema, 50_000_000)) as BackupFile;
    try {
      const result = await repo.importAll(backup);
      // Settings are restored only on a fresh install, so a restore never undoes current choices.
      if (backup.settings && (await repo.rawSettings()) === null) await repo.saveSettings(readSettings(backup.settings));
      return Response.json(result);
    } catch (error) {
      console.error("Backup import failed:", error);
      throw new ApiError(422, "invalid_backup", "This backup is damaged and was not imported. Nothing was changed.");
    }
  },
  { perMinute: 5 },
);
