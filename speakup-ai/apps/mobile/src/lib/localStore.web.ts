import type { LocalStore, PendingRecording } from './localStore.types';

type Row = { id: string; item: PendingRecording; audio: Blob };
const PREFIX = 'speakup:';

let opening: Promise<IDBDatabase> | undefined;
const db = () =>
  (opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('speakup', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('pending', { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));

async function run<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const store = (await db()).transaction('pending', mode).objectStore('pending');
  return new Promise((resolve, reject) => {
    const req = work(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Browser version: settings in localStorage, recordings in IndexedDB. Phones use SQLite and files. */
export const localStore: LocalStore = {
  async get(key) {
    return localStorage.getItem(PREFIX + key);
  },
  async set(key, value) {
    localStorage.setItem(PREFIX + key, value);
  },
  async remove(key) {
    localStorage.removeItem(PREFIX + key);
  },
  async removePrefix(prefix) {
    for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX + prefix)) localStorage.removeItem(k);
  },
  async addPending(item, clip) {
    const audio = await (await fetch(clip.uri)).blob();
    await run('readwrite', (s) => s.put({ id: item.id, item, audio } satisfies Row));
  },
  async pending(owner) {
    const rows = (await run('readonly', (s) => s.getAll())) as Row[];
    return rows.map((r) => r.item).filter((i) => i.owner === owner).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },
  async pendingClip(item) {
    const row = (await run('readonly', (s) => s.get(item.id))) as Row | undefined;
    return row ? { uri: URL.createObjectURL(row.audio), mime: item.mime, durationMs: 0 } : null;
  },
  async removePending(id) {
    await run('readwrite', (s) => s.delete(id));
  },
};
