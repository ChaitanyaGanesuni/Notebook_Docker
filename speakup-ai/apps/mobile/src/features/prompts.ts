import { findSoloExercise, type PromptSetDto } from '@speakup/shared';
import { api } from '@/lib/api';
import { localStore } from '@/lib/localStore';

const ready = new Map<string, string[]>();
const loading = new Map<string, Promise<void>>();
/** Longer than this and a built-in prompt is better than waiting. The fresh ones are kept for next time. */
const PATIENCE_MS = 3500;
const REMEMBER = 14;

async function recent(key: string): Promise<string[]> {
  const saved = await localStore.get(`prompts:${key}`).catch(() => null);
  return saved ? (JSON.parse(saved) as string[]) : [];
}
function fetchMore(key: string, avoid: string[]): Promise<void> {
  const running = loading.get(key);
  if (running) return running;
  const job = api
    .json<PromptSetDto>('POST', '/exercises/prompts', { exercise: key, count: 5, avoid })
    .then((r) => void (r.source === 'AI' && ready.set(key, [...(ready.get(key) ?? []), ...r.prompts])), () => undefined)
    .finally(() => loading.delete(key));
  loading.set(key, job);
  return job;
}

/** A prompt the learner has not had lately: fresh from the AI when it answers in time, otherwise from the built-in set. */
export async function nextPrompt(key: string): Promise<string> {
  const used = await recent(key);
  if (!ready.get(key)?.length) await Promise.race([fetchMore(key, used), new Promise((r) => setTimeout(r, PATIENCE_MS))]);
  const queue = ready.get(key) ?? [];
  let prompt = queue.shift();
  ready.set(key, queue);
  if (!prompt) {
    const all = findSoloExercise(key)!.prompts;
    const unused = all.filter((p) => !used.includes(p));
    const pool = unused.length ? unused : all;
    prompt = pool[Math.floor(Math.random() * pool.length)]!;
  }
  void localStore.set(`prompts:${key}`, JSON.stringify([prompt, ...used.filter((p) => p !== prompt)].slice(0, REMEMBER)));
  return prompt;
}
