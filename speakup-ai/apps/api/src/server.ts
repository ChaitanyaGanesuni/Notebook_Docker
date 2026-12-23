import { createApp } from './app';
import { AudioStore } from './audio/store';
import { loadConfig } from './config';
import { createDb } from './db';
import { LocalKokoro, LocalWhisper } from './providers/local';
import { buildProviders } from './providers/registry';
import { removeAbandoned } from './services/privacy';

const config = loadConfig();
const db = createDb(config.DATABASE_URL);
const providers = buildProviders(config);
const audio = new AudioStore(config.audioDir);

await db.$queryRaw`SELECT 1`.catch((err: unknown) => {
  console.error('Cannot reach the database. Check DATABASE_URL and that PostgreSQL is running.\n', (err as Error).message);
  process.exit(1);
});

const server = createApp({ config, db, providers, audio }).listen(config.PORT, config.HOST, () => {
  const names = (list: { label: string }[]) => list.map((p) => p.label).join(', ') || 'none';
  console.log(`SpeakUp AI is running on http://localhost:${config.PORT}`);
  console.log(`  conversation: ${names(providers.llm)}\n  speech to text: ${names(providers.stt)}\n  voice: ${names(providers.tts) === 'none' ? 'your device' : names(providers.tts)}\n  pronunciation: ${names(providers.pronunciation)}`);
  if (!providers.llm.length) console.warn('  No AI model is set up. Conversations and language feedback need one; see README.md.');
});
// A ten-minute talk plus evaluation can take a while on a small machine.
server.requestTimeout = 15 * 60_000;

for (const p of [...providers.stt, ...providers.tts]) {
  if (p instanceof LocalWhisper || p instanceof LocalKokoro) p.warmUp().then(() => console.log(`  ${p.label}: ready`), (err: unknown) => console.error(`  ${p.label} could not load: ${(err as Error).message}`));
}

const sweep = async () => {
  try {
    const recordings = await audio.sweep(db);
    if (recordings) console.log(`Deleted ${recordings} recordings past their retention date.`);
    const sessions = await removeAbandoned(db, audio);
    if (sessions) console.log(`Deleted ${sessions} conversations that were never finished.`);
  } catch (err) {
    console.error('Clean-up failed:', err);
  }
};
void sweep();
const timer = setInterval(sweep, 6 * 3_600_000);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    clearInterval(timer);
    server.close(() => void db.$disconnect().then(() => process.exit(0)));
    setTimeout(() => process.exit(0), 8000).unref();
  });
}
