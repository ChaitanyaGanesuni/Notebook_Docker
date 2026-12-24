/** Writes src/ui/icons.ts with only the Phosphor icons this app uses: npx -p @phosphor-icons/core node scripts/ui-icons.mjs <folder of @phosphor-icons/core> */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const from = path.resolve(process.argv[2] ?? '../../node_modules/@phosphor-icons/core');
const NAMES = `arrow-left arrow-right arrow-up-right arrow-down-right arrow-counter-clockwise arrows-clockwise repeat x plus minus check check-circle caret-right caret-up caret-down
info warning warning-circle lock-simple microphone microphone-slash play pause stop speaker-high waveform keyboard clock timer closed-captioning
sun-horizon squares-four path chart-bar gear-six chat-circle-dots briefcase user-focus lightning microphone-stage bookmark-simple
fire shuffle trash file-x shield-check sign-out table export cpu hand-tap sparkle quotes target trophy`.split(/\s+/);

const paths = (name, weight) => {
  const svg = readFileSync(path.join(from, 'assets', weight, `${name}-${weight}.svg`), 'utf8');
  const d = [...svg.matchAll(/<path d="([^"]+)"/g)].map((m) => m[1]);
  if (!d.length || /<(circle|rect|line|polyline)/.test(svg)) throw new Error(`${name} is not made of paths`);
  return d.join('');
};
const body = NAMES.map((n) => `  '${n}': ['${paths(n, 'bold')}', '${paths(n, 'fill')}'],`).join('\n');
writeFileSync('src/ui/icons.ts', `/** Phosphor Icons (MIT, https://phosphoricons.com). Written by scripts/ui-icons.mjs. Each icon: outline, solid. */\nexport const ICONS = {\n${body}\n} as const;\nexport type IconName = keyof typeof ICONS;\n`);
console.log(`${NAMES.length} icons`);
