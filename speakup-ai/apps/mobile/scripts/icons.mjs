// Draws the app icons from one picture: the sun, with a voice running through it along the horizon. Run: node scripts/icons.mjs (needs Playwright).
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const out = new URL('../assets/images/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });

const gradient = `<defs>
<linearGradient id="sun" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#FFC27A"/><stop offset="1" stop-color="#FF5B36"/></linearGradient>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#06232D"/><stop offset=".62" stop-color="#17606C"/></linearGradient>
<radialGradient id="glow"><stop offset=".5" stop-color="#FF7A45" stop-opacity=".5"/><stop offset="1" stop-color="#FF7A45" stop-opacity="0"/></radialGradient></defs>`;
const R = 290;
/** Loud moments of one sentence: where, how loud, how long. */
const SOUNDS = [[-168, 40, 62], [-6, 92, 78], [158, 54, 58]];
const half = (x) => 13 + SOUNDS.reduce((sum, [at, loud, long]) => sum + loud * Math.exp(-(((x - at) / long) ** 2)), 0);
const xs = Array.from({ length: 217 }, (_, i) => -432 + i * 4);
const point = (x, side) => `${512 + x} ${(512 + side * half(x)).toFixed(1)}`;
const VOICE = `M${xs.map((x) => point(x, -1)).join('L')}L${[...xs].reverse().map((x) => point(x, 1)).join('L')}Z`;
const disc = `M${512 - R} 512A${R} ${R} 0 1 1 ${512 + R} 512A${R} ${R} 0 1 1 ${512 - R} 512Z`;
/** Inside the sun the voice is cut out, outside it is light. */
const mark = (sun, voice) => `<mask id="cut"><rect width="1024" height="1024" fill="#fff"/><path d="${VOICE}" fill="#000"/></mask><mask id="out"><rect width="1024" height="1024" fill="#fff"/><path d="${disc}" fill="#000"/></mask><path d="${disc}" fill="${sun}" mask="url(#cut)"/><path d="${VOICE}" fill="${voice}" mask="url(#out)"/>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${gradient}${body}</svg>`;
const about = (scale, body) => `<g transform="translate(512 512) scale(${scale}) translate(-512 -512)">${body}</g>`;
const files = {
  'icon.png': [1024, svg(`<rect width="1024" height="1024" fill="url(#sky)"/>${about(1, `<circle cx="512" cy="512" r="500" fill="url(#glow)"/><circle cx="512" cy="512" r="${R - 2}" fill="#0B3542"/>${mark('url(#sun)', '#FFB56B')}`)}`)],
  // Android may crop the outer third of the foreground layer.
  'android-icon-foreground.png': [1024, svg(about(0.72, mark('url(#sun)', '#FFB56B')))],
  'android-icon-monochrome.png': [1024, svg(about(0.72, mark('#000', '#000')))],
  'splash-icon.png': [512, svg(about(1.1, mark('url(#sun)', '#FF8A50')))],
  'favicon.png': [96, svg(`<rect width="1024" height="1024" rx="240" fill="url(#sky)"/>${about(1.12, mark('url(#sun)', '#FFB56B'))}`)],
};
const browser = await chromium.launch();
for (const [name, [size, body]] of Object.entries(files)) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${body}`);
  await page.screenshot({ path: out + name, omitBackground: true });
  await page.close();
}
await browser.close();
