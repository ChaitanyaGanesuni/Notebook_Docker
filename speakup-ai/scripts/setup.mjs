/** npm run setup: writes .env, prepares the database, and says what is still missing. Safe to run again. */
import { execFileSync, spawnSync } from 'node:child_process';
import { randomBytes, randomInt } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createConnection } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const has = (cmd, ...args) => spawnSync(cmd, args, { stdio: 'ignore' }).status === 0;
const stop = (text) => {
  console.error(`\n${text}`);
  process.exit(1);
};

if (Number(process.versions.node.split('.')[0]) < 22) stop(`Node.js 22 or newer is needed. This is ${process.versions.node}.`);

if (existsSync('.env')) console.log('.env is already there, so it was left as it is.');
else {
  const password = randomBytes(18).toString('hex');
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const part = () => Array.from({ length: 4 }, () => letters[randomInt(letters.length)]).join('');
  const fill = { JWT_SECRET: randomBytes(32).toString('hex'), POSTGRES_PASSWORD: password, PERSONAL_ACCESS_CODE: `${part()}-${part()}-${part()}`, DATABASE_URL: `postgresql://speakup:${password}@localhost:5432/speakup` };
  const text = readFileSync('.env.example', 'utf8').replace(/^([A-Z_]+)=.*$/gm, (line, key) => (fill[key] ? `${key}=${fill[key]}` : line));
  writeFileSync('.env', text, { mode: 0o600 });
  console.log(`Wrote .env with new secrets. Your access code is ${fill.PERSONAL_ACCESS_CODE} (also in .env).`);
}
process.loadEnvFile('.env');
const env = process.env;

const db = new URL(env.DATABASE_URL);
const reachable = () =>
  new Promise((resolve) => {
    const s = createConnection({ host: db.hostname, port: Number(db.port || 5432), timeout: 2000 }, () => (s.destroy(), resolve(true)));
    for (const e of ['error', 'timeout']) s.on(e, () => (s.destroy(), resolve(false)));
  });
if (!(await reachable())) {
  if (db.hostname !== 'localhost' || !has('docker', 'compose', 'version') || !has('docker', 'info'))
    stop(`No PostgreSQL answers at ${db.host}.\nEither start Docker and run this again, or install PostgreSQL, create a database, and put its address in DATABASE_URL in .env.`);
  console.log('Starting PostgreSQL in Docker…');
  execFileSync('docker', ['compose', 'up', '-d', '--wait', 'db'], { stdio: 'inherit' });
}

console.log('Preparing the database…');
const prisma = (...args) => spawnSync('npx', ['prisma', ...args], { cwd: 'apps/api', encoding: 'utf8', shell: process.platform === 'win32' });
for (const args of [['generate'], ['migrate', 'deploy']]) {
  const r = prisma(...args);
  if (r.status !== 0) stop(`The database could not be prepared:\n${(r.stderr || r.stdout).trim()}\n\nIf it says the sign-in failed, the database was created with another password than the one in DATABASE_URL.`);
}

const missing = [];
if (!has(env.FFMPEG_PATH || 'ffmpeg', '-version')) missing.push('ffmpeg is not installed. Recordings cannot be read without it: https://ffmpeg.org/download.html');
if (!['GROQ_API_KEY', 'GEMINI_API_KEY', 'OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'OPENROUTER_API_KEY', 'LLM_BASE_URL', 'OLLAMA_MODEL'].some((k) => env[k]))
  missing.push('No AI is set up, so there are no conversations yet. The quickest free way is a Groq key as GROQ_API_KEY in .env: https://console.groq.com/keys');
console.log(missing.length ? `\nStill to do:\n${missing.map((m) => `  - ${m}`).join('\n')}` : '\nEverything is ready.');
console.log('\nThen:\n  npm run build:web && npm run dev:api     open http://localhost:4000 in Chrome\n  npm run dev:app                          the phone app, see docs/ANDROID_BUILD.md');
