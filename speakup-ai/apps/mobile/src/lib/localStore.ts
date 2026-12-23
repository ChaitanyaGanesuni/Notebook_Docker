import { Directory, File, Paths } from 'expo-file-system';
import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import type { AudioClip, LocalStore, PendingRecording } from './localStore.types';

let opening: Promise<SQLiteDatabase> | undefined;
const db = () =>
  (opening ??= (async () => {
    const d = await openDatabaseAsync('speakup.db');
    await d.execAsync(`
      PRAGMA journal_mode = WAL;
      CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS pending (id TEXT PRIMARY KEY NOT NULL, owner TEXT NOT NULL, created_at TEXT NOT NULL, item TEXT NOT NULL, file TEXT NOT NULL);
    `);
    return d;
  })());

const folder = () => new Directory(Paths.document, 'pending');

export const localStore: LocalStore = {
  async get(key) {
    return (await (await db()).getFirstAsync<{ value: string }>('SELECT value FROM kv WHERE key = ?', key))?.value ?? null;
  },
  async set(key, value) {
    await (await db()).runAsync('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', key, value);
  },
  async remove(key) {
    await (await db()).runAsync('DELETE FROM kv WHERE key = ?', key);
  },
  async removePrefix(prefix) {
    await (await db()).runAsync('DELETE FROM kv WHERE substr(key, 1, ?) = ?', prefix.length, prefix);
  },
  async addPending(item: PendingRecording, clip: AudioClip) {
    const dir = folder();
    if (!dir.exists) dir.create({ intermediates: true });
    const source = new File(clip.uri);
    const name = `${item.id}${source.extension || '.m4a'}`;
    // The recorder writes to the cache, which the system may empty at any time.
    await source.copy(new File(dir, name));
    await (await db()).runAsync('INSERT OR REPLACE INTO pending (id, owner, created_at, item, file) VALUES (?, ?, ?, ?, ?)', item.id, item.owner, item.createdAt, JSON.stringify(item), name);
  },
  async pending(owner) {
    return (await (await db()).getAllAsync<{ item: string }>('SELECT item FROM pending WHERE owner = ? ORDER BY created_at', owner)).map((r) => JSON.parse(r.item) as PendingRecording);
  },
  async pendingClip(item) {
    const row = await (await db()).getFirstAsync<{ file: string }>('SELECT file FROM pending WHERE id = ?', item.id);
    const file = row && new File(folder(), row.file);
    return file?.exists ? { uri: file.uri, mime: item.mime, durationMs: 0 } : null;
  },
  async removePending(id) {
    const row = await (await db()).getFirstAsync<{ file: string }>('SELECT file FROM pending WHERE id = ?', id);
    if (row) {
      const file = new File(folder(), row.file);
      if (file.exists) file.delete();
    }
    await (await db()).runAsync('DELETE FROM pending WHERE id = ?', id);
  },
};
