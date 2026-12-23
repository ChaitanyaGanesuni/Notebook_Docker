import { execFileSync } from 'node:child_process';

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL ?? 'postgresql://speakup:speakup@localhost:5432/speakup_test';

export default function setup(): void {
  if (!/test/.test(new URL(TEST_DATABASE_URL).pathname)) throw new Error('Tests empty the database. Point TEST_DATABASE_URL at one with "test" in its name.');
  execFileSync('npx', ['prisma', 'migrate', 'deploy'], { env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL }, stdio: 'pipe' });
}
