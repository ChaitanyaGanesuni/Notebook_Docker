import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { migrate } from "@/database/migrations";
import { PostgresDatabase, toPostgresSql } from "@/database/postgres";
import { Repository } from "@/database/repository";
import { SqliteDatabase } from "@/database/sqlite";
import type { Database } from "@/database/types";
import { readSettings, sessionConfig } from "@/lib/settings";
import { finishedDemo } from "../helpers/demo";
import { postgresAvailable, startPostgres } from "../helpers/postgres";
import { memoryRepo } from "../helpers/repo";

const config = sessionConfig(readSettings(null));
const notice = (message: string) => ({ type: "notice" as const, stage: "brief" as const, round: 0, agentId: null, payload: { level: "info" as const, message } });

// The same promises are checked against both databases.
describe.each([
  { name: "SQLite", available: true, open: async () => ({ db: new SqliteDatabase(path.join(mkdtempSync(path.join(tmpdir(), "council-db-")), "a.db")) as Database, stop: () => undefined as void }) },
  { name: "PostgreSQL", available: postgresAvailable, open: async () => { const server = await startPostgres(); return { db: new PostgresDatabase(server.url) as Database, stop: server.stop }; } },
])("$name", ({ available, open }) => {
  describe.skipIf(!available)("keeps its promises", () => {
    let db: Database;
    let stop: () => void;
    let asha: Repository;
    let ravi: Repository;
    beforeAll(async () => {
      ({ db, stop } = await open());
      await migrate(db);
      await migrate(db); // Starting twice must be harmless.
      asha = new Repository(db, "asha");
      ravi = new Repository(db, "ravi");
    }, 40_000);
    afterAll(async () => {
      await db.close();
      stop();
    });

    test("a whole meeting is saved and read back the same", async () => {
      const session = await finishedDemo(asha);
      expect(session).toMatchObject({ status: "completed", isDemo: true, verdict: { outcome: "PROCEED_WITH_CONDITIONS" } });
      expect(session.intake.problem).toContain("₹50,000");
      const events = await asha.events(session.id);
      expect(events.map((e) => e.seq)).toEqual(events.map((_, i) => i + 1));
      expect(await asha.events(session.id, events.length - 2)).toEqual(events.slice(-2));
      expect((await asha.tasks(session.id)).map((t) => t.position)).toEqual([...Array(12).keys()]);
      const { items, total } = await asha.listSessions({ search: "ONLINE business", limit: 10 });
      expect(total).toBe(1);
      expect(items[0]).toMatchObject({ id: session.id, taskCount: 12, taskProgress: 0, outcome: "PROCEED_WITH_CONDITIONS" });
      expect((await asha.listSessions({ search: "100%", limit: 10 })).total).toBe(0);
    });

    test("one person can never reach another's work", async () => {
      const { id } = await asha.createSession({ title: "Private", intake: { problem: "A private matter of mine" }, config });
      await asha.appendEvent(id, notice("secret"));
      await asha.saveSecret("anthropic", "cipher", "…abcd");
      await asha.saveSettings({ effort: "high" });
      const template = await asha.addTemplate("Mine", { agentIds: ["strategist"], maxDebateRounds: 2 });

      expect(await ravi.session(id)).toBeNull();
      expect(await ravi.events(id)).toEqual([]);
      expect(await ravi.tasks(id)).toEqual([]);
      expect(await ravi.sources(id)).toEqual([]);
      expect(await ravi.deliverables(id)).toEqual([]);
      expect((await ravi.listSessions({ limit: 50 })).total).toBe(0);
      expect(await ravi.secret("anthropic")).toBeNull();
      expect(await ravi.rawSettings()).toBeNull();
      expect(await ravi.templates()).toEqual([]);
      expect(await ravi.deleteSession(id)).toBe(false);
      expect(await ravi.deleteTemplate(template.id)).toBe(false);
      await ravi.updateSession(id, { title: "Taken over" });
      expect((await asha.session(id))!.title).toBe("Private");
      expect((await ravi.exportAll()).tables.sessions).toEqual([]);
    });

    test("events written at the same moment keep their order without gaps", async () => {
      const { id } = await asha.createSession({ title: "Busy", intake: { problem: "Many voices at the same time" }, config });
      await Promise.all(Array.from({ length: 25 }, (_, i) => asha.appendEvent(id, notice(`n${i}`))));
      const events = await asha.events(id);
      expect(events.map((e) => e.seq)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1));
      expect(events.map((e) => (e.payload as { message: string }).message)).toEqual(Array.from({ length: 25 }, (_, i) => `n${i}`));
    });

    test("only one runner can hold a session", async () => {
      const { id } = await asha.createSession({ title: "Leased", intake: { problem: "Who is in charge of this?" }, config });
      const claims = await Promise.all(["a", "b", "c"].map((lease) => asha.acquireLease(id, lease, 60_000)));
      expect(claims.filter(Boolean)).toHaveLength(1);
      const winner = ["a", "b", "c"][claims.indexOf(true)];
      expect(await asha.acquireLease(id, winner, 60_000)).toBe(true);
      await asha.releaseLease(id, winner);
      expect(await asha.acquireLease(id, "d", 60_000)).toBe(true);
    });

    test("deleting a session deletes everything in it", async () => {
      const session = await finishedDemo(asha);
      expect(await asha.deleteSession(session.id)).toBe(true);
      for (const table of ["events", "tasks", "deliverables", "llm_calls", "sources"]) {
        expect(await db.all(`SELECT * FROM ${table} WHERE session_id = ?`, [session.id])).toEqual([]);
      }
    });

    test("retention removes old sessions but keeps starred ones", async () => {
      const keeper = await ravi.createSession({ title: "Star", intake: { problem: "Something worth keeping" }, config });
      const old = await ravi.createSession({ title: "Old", intake: { problem: "Something to forget soon" }, config });
      await ravi.updateSession(keeper.id, { starred: true });
      expect(await ravi.deleteSessionsBefore("2000-01-01")).toBe(0);
      expect(await ravi.deleteSessionsBefore("2999-01-01")).toBe(1);
      expect(await ravi.session(old.id)).toBeNull();
      expect(await ravi.session(keeper.id)).not.toBeNull();
      expect(await ravi.deleteAllSessions()).toBe(1);
    });

    test("a transaction that fails leaves nothing behind", async () => {
      await expect(
        db.transaction(async (tx) => {
          await tx.run("INSERT INTO templates (id, owner_id, name, data, created_at) VALUES (?, ?, ?, ?, ?)", ["t-half", "asha", "Half", "{}", "2026-01-01"]);
          throw new Error("power cut");
        }),
      ).rejects.toThrow("power cut");
      expect((await asha.templates()).some((t) => t.id === "t-half")).toBe(false);
    });

    test("text with odd characters is accepted", async () => {
      const { id } = await asha.createSession({ title: "zero\0byte 🎉 \"quoted\" it's?", intake: { problem: "Odd \0 text with ? and 'quotes'" }, config });
      expect((await asha.session(id))!.title).toBe("zerobyte 🎉 \"quoted\" it's?");
    });

    test("a backup restores on a new server, without keys and without overwriting", async () => {
      const session = await finishedDemo(asha);
      await asha.saveSecret("openrouter", "cipher-text", "…wxyz");
      const backup = JSON.parse(JSON.stringify(await asha.exportAll()));
      expect(JSON.stringify(backup)).not.toContain("cipher-text");

      const fresh = await memoryRepo("someone");
      const first = await fresh.importAll(backup);
      expect(first).toEqual({ sessions: backup.tables.sessions.length, skipped: 0 });
      expect(await fresh.events(session.id)).toEqual(await asha.events(session.id));
      expect(await fresh.tasks(session.id)).toEqual(await asha.tasks(session.id));
      await fresh.updateSession(session.id, { title: "Renamed here" });
      expect(await fresh.importAll(backup)).toEqual({ sessions: 0, skipped: first.sessions });
      expect((await fresh.session(session.id))!.title).toBe("Renamed here");

      const hostile = { ...backup, tables: { ...backup.tables, sessions: [{ ...backup.tables.sessions[0], id: "new", "title) VALUES ('x'); --": "x" }] } };
      await expect(fresh.importAll(hostile)).rejects.toThrow(/invalid column/);
      expect(await fresh.session("new")).toBeNull();
    });
  });
});

test("question marks inside quoted text are not taken for values", () => {
  expect(toPostgresSql("SELECT '?' , 'it''s ?' FROM t WHERE a = ? AND b = ?")).toBe("SELECT '?' , 'it''s ?' FROM t WHERE a = $1 AND b = $2");
});
