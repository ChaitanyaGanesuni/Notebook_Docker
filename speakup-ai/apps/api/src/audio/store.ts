import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Db } from '../db';

const EXTENSIONS: Record<string, string> = { 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/m4a': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3' };

/** Recordings on disk. Used only when the learner has turned storage on; otherwise audio never leaves memory. */
export class AudioStore {
  constructor(private readonly dir: string) {}

  /** File names are generated here, so nothing from a request can choose a path. */
  async save(userId: string, data: Buffer, mime: string): Promise<{ file: string; mime: string }> {
    const base = mime.split(';')[0]!.trim().toLowerCase();
    const ext = EXTENSIONS[base] ?? 'bin';
    const folder = path.join(this.dir, userId);
    await mkdir(folder, { recursive: true });
    const name = `${randomUUID()}.${ext}`;
    await writeFile(path.join(folder, name), data, { mode: 0o600 });
    return { file: `${userId}/${name}`, mime: EXTENSIONS[base] ? base : 'application/octet-stream' };
  }

  resolve(file: string): string {
    const full = path.resolve(this.dir, file);
    if (!full.startsWith(path.resolve(this.dir) + path.sep)) throw new Error('Audio path escapes the storage folder');
    return full;
  }

  async remove(files: readonly (string | null)[]): Promise<void> {
    await Promise.all(files.filter((f): f is string => !!f).map((f) => rm(this.resolve(f), { force: true })));
  }

  async removeUser(userId: string): Promise<void> {
    await rm(this.resolve(userId), { recursive: true, force: true });
  }

  async count(userId: string): Promise<number> {
    return (await readdir(this.resolve(userId)).catch(() => [])).length;
  }

  /** Deletes recordings past their retention date. */
  async sweep(db: Db, now = new Date()): Promise<number> {
    const expired = await db.conversationMessage.findMany({ where: { audioExpires: { lt: now }, audioFile: { not: null } }, select: { id: true, audioFile: true }, take: 500 });
    if (!expired.length) return 0;
    await this.remove(expired.map((m) => m.audioFile));
    await db.conversationMessage.updateMany({ where: { id: { in: expired.map((m) => m.id) } }, data: { audioFile: null, audioMime: null, audioExpires: null } });
    return expired.length;
  }
}
