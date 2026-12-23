import { isOffline } from './api';
import { localStore } from './localStore';

const PREFIX = 'cache:';

/** Runs the request; when the server cannot be reached, returns the last answer saved on this device. */
export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  try {
    const value = await load();
    void localStore.set(PREFIX + key, JSON.stringify(value)).catch(() => undefined);
    return value;
  } catch (err) {
    if (!isOffline(err)) throw err;
    const saved = await localStore.get(PREFIX + key).catch(() => null);
    if (saved === null) throw err;
    return JSON.parse(saved) as T;
  }
}
export const clearCache = () => localStore.removePrefix(PREFIX);
