// Draws the app icons from one shape: a voice, with a gap where a pause was. Run: node scripts/icons.mjs (needs Playwright).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../assets/images/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const BARS = [[-150, 90], [-75, 210], [0, 330], [75, 180], [150, 110]];
const wave = (fill, s = 1) => BARS.map(([x, h]) => `<rect x="${512 + x * s - 24 * s}" y="${512 - (h * s) / 2}" width="${48 * s}" height="${h * s}" rx="${24 * s}" fill="${fill}"/>`).join('');
const gradient = '<defs><linearGradient id="g" x1=".15" y1="0" x2=".85" y2="1"><stop stop-color="#FF6B4A"/><stop offset="1" stop-color="#FFB25E"/></linearGradient></defs>';
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${gradient}${body}</svg>`;
const files = {
  'icon.png': [1024, svg(`<rect width="1024" height="1024" fill="url(#g)"/>${wave('#2B0D04', 1.35)}`)],
  'android-icon-foreground.png': [1024, svg(wave('#2B0D04', 1.05))],
  'android-icon-monochrome.png': [1024, svg(wave('#000', 1.05))],
  'splash-icon.png': [512, svg(`<circle cx="512" cy="512" r="500" fill="url(#g)"/>${wave('#2B0D04', 1.4)}`)],
  'favicon.png': [96, svg(`<circle cx="512" cy="512" r="512" fill="url(#g)"/>${wave('#2B0D04', 1.6)}`)],
};
const browser = await chromium.launch();
for (const [name, [size, body]] of Object.entries(files)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${body}`);
  await page.screenshot({ path: out + name, omitBackground: true });
  await page.close();
}
await browser.close();
