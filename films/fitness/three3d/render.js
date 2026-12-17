// Headless deterministic renderer: node render.js <scene.js> <out.mp4> [--from N --to M --stills dir --every K]
// Serves films/insideyou over a local port, opens the scene in Chromium (WebGL2 on SwiftShader),
// calls renderFrame(n) per frame and pipes PNGs into ffmpeg.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const scene = args[0], out = args[1];
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.ttf': 'font/ttf', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg' };

const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  if (u === '/page.html') {
    res.writeHead(200, { 'content-type': 'text/html' });
    return res.end(`<!doctype html><meta charset=utf-8><body style="margin:0;background:#000">
<script type=importmap>{"imports":{"three":"/three3d/node_modules/three/build/three.module.js","three/addons/":"/three3d/node_modules/three/examples/jsm/"}}</script>
<script type=module src="/three3d/${scene}"></script>`);
  }
  const f = path.join(ROOT, u);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 400, height: 700 } });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => { console.error('[pageerror]', e.message); process.exit(1); });
  await page.goto(`http://127.0.0.1:${port}/page.html`);
  await page.waitForFunction(() => window.ready && window.META, null, { timeout: 60000 });
  await page.evaluate(() => window.ready);
  const META = await page.evaluate(() => window.META);
  const from = +opt('from', 0), to = +opt('to', META.FRAMES), stills = opt('stills'), every = +opt('every', 0);
  let ff;
  if (out && out !== '-') {
    ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(META.FPS), '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  }
  if (stills) fs.mkdirSync(stills, { recursive: true });
  const t0 = Date.now();
  const list = opt('list') ? opt('list').split(',').map(Number) : null;
  const seq = list || Array.from({ length: to - from }, (_, i) => from + i);
  for (const n of seq) {
    const url = await page.evaluate((n) => window.renderFrame(n), n);
    const buf = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    if (ff) { if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r)); }
    if (stills && (list || (every ? (n - from) % every === 0 : true))) fs.writeFileSync(path.join(stills, `f${String(n).padStart(4, '0')}.png`), buf);
    if (n % 90 === 0) console.log(`frame ${n}  ${((Date.now() - t0) / (seq.indexOf(n) + 1)).toFixed(0)} ms/frame`);
  }
  if (ff) { ff.stdin.end(); await new Promise(r => ff.on('close', r)); }
  await browser.close(); server.close();
  console.log('done', out || '', ((Date.now() - t0) / 1000).toFixed(1) + ' s');
})();
