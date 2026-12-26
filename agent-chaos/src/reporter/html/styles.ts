import { FONT_WOFF2 } from './font.js';

/**
 * Deep petrol page, one bright strip of recorder paper, chalk for everything the reader should
 * read. Warm colours only ever mean severity, and violet only ever means "we injected this".
 */
export const STYLES = `
@font-face { font-family: Archivo; src: url(data:font/woff2;base64,${FONT_WOFF2}) format('woff2'); font-weight: 400 800; font-stretch: 100% 125%; font-display: block; }
:root {
  color-scheme: dark;
  --page: #0d2b31; --well: #081e23; --panel: #143a42; --raised: #1c4a53; --line: #24505a; --edge: #3f7480;
  --ink: #f1f5f2; --muted: #a3bfc2; --chalk: #cfe3de; --ok: #8fd6cf;
  --critical: #ff5a4d; --high: #ffa14a; --medium: #ffe58f; --low: #a3bfc2; --good: #4fd08a; --fault: #b794ff;
  --paper: #dfe8e3; --paper-ink: #0d2b31; --paper-muted: #46666b;
  --out: cubic-bezier(.2, .8, .2, 1); --stamp: cubic-bezier(.3, 1.5, .5, 1);
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
* { box-sizing: border-box; min-width: 0; }
html { scroll-behavior: smooth; scroll-padding-top: 76px; }
body { margin: 0; background: var(--page); color: var(--ink); font: 16px/1.55 Archivo, system-ui, sans-serif; overflow-x: clip; }
body.locked { overflow: hidden; }
h1, h2, h3, h4, p, ul, ol, dl, dd, figure, blockquote { margin: 0; padding: 0; }
ul, ol { list-style: none; }
h1, h2, .display { font-stretch: 122%; font-weight: 800; letter-spacing: -.015em; line-height: 1.05; text-wrap: balance; }
h2 { font-size: clamp(28px, 3.4vw, 40px); }
h3 { font-size: 20px; font-weight: 700; line-height: 1.25; }
a { color: inherit; text-decoration-color: var(--edge); text-underline-offset: 4px; }
a:hover { text-decoration-color: currentColor; }
button, select, input { font: inherit; color: inherit; }
button { cursor: pointer; }
code, pre { font-family: var(--mono); }
:focus-visible { outline: 3px solid var(--ok); outline-offset: 3px; border-radius: 6px; }
::selection { background: var(--ok); color: var(--page); }
[hidden] { display: none !important; }
html:not(.js) .needs-js { display: none; }
html:not(.js) .explorer { grid-template-columns: minmax(0, 860px); }
.wrap { width: 100%; max-width: 1288px; margin-inline: auto; padding-inline: max(24px, 3vw); }
.muted { color: var(--muted); }
.num { font-variant-numeric: tabular-nums; }
.icon { width: 1.1em; height: 1.1em; flex: none; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.icon .solid { fill: currentColor; stroke: none; }
.critical { --c: var(--critical); --on: #2a0502; } .high { --c: var(--high); --on: #2b1400; }
.medium { --c: var(--medium); --on: #2b2300; } .low { --c: var(--low); --on: #0d2b31; }

.primary, .quiet { display: inline-flex; align-items: center; justify-content: center; gap: 9px; min-height: 44px; padding: 9px 18px; border-radius: 10px; border: 0; font-weight: 600; text-decoration: none; white-space: nowrap; transition: background .18s, color .18s, transform .18s var(--out); }
.primary { background: var(--ink); color: var(--page); }
.primary:hover { background: var(--ok); }
.quiet { background: var(--raised); }
.quiet:hover { background: var(--edge); }
.primary:active, .quiet:active { transform: scale(.97); }

/* Characters */
.sprite { position: absolute; width: 0; height: 0; }
.face { display: block; width: 100%; height: auto; overflow: visible; fill: none; stroke: var(--page); stroke-width: 3; stroke-linecap: round; stroke-linejoin: round; }
.face .skin { fill: var(--chalk); stroke: none; }
.face .dot { fill: var(--page); stroke: none; }
.face .antenna { stroke: var(--chalk); transform-origin: 32px 13px; transition: transform .3s var(--stamp); }
.face .tip { fill: var(--chalk); stroke: none; transition: fill .2s; }
.face .lit { stroke: var(--ok); transition: stroke .2s; }
.face .lit circle { fill: var(--ok); }
.face [class*="if-"] { display: none; }
.face[data-mood="good"] .if-good, .face[data-mood="worried"] .if-worried, .face[data-mood="broken"] .if-broken { display: inline; }
.face[data-mood="worried"] .lit { stroke: var(--high); } .face[data-mood="worried"] .lit circle, .face[data-mood="worried"] .tip { fill: var(--high); }
.face[data-mood="broken"] .lit { stroke: var(--critical); } .face[data-mood="broken"] .tip { fill: var(--critical); }
.face[data-mood="broken"] .antenna { transform: rotate(24deg); }
#bot .lit > g { transform: translate(var(--look-x, 0), var(--look-y, 0)); transition: transform .18s var(--out); }

/* Bar that follows the reader once the headline is gone */
.bar { position: fixed; z-index: 20; inset: 0 0 auto; background: var(--well); transform: translateY(-101%); visibility: hidden; transition: transform .35s var(--out), visibility .35s; }
.bar.on { transform: none; visibility: visible; }
.bar .wrap { display: flex; align-items: center; gap: 22px; height: 60px; }
.bar-score { display: flex; align-items: center; gap: 10px; font-weight: 700; white-space: nowrap; }
.bar-score .face { width: 30px; }
.bar nav { display: flex; gap: 4px; overflow-x: auto; scrollbar-width: none; }
.bar nav a { padding: 10px 12px; border-radius: 8px; color: var(--muted); text-decoration: none; white-space: nowrap; transition: color .18s, background .18s; }
.bar nav a:hover { color: var(--ink); }
.bar nav a[aria-current] { color: var(--ink); background: var(--raised); }

/* Hero */
.top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 24px; padding-block: 22px; color: var(--muted); font-size: 14px; }
.top b { color: var(--ink); font-size: 16px; font-stretch: 122%; font-weight: 800; }
.hero-main { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 28px 64px; align-items: center; padding-block: 22px 40px; }
.hero h1 { font-size: clamp(34px, 4.6vw, 58px); margin-top: 10px; max-width: 14em; }
.hero-about { color: var(--muted); max-width: 60ch; margin-top: 18px; }
.hero-actions { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 26px; }
.score { display: flex; align-items: center; gap: 26px; }
.score .face { width: clamp(92px, 11vw, 148px); }
.score-number { font-size: clamp(96px, 13vw, 176px); line-height: .8; letter-spacing: -.045em; min-width: 1.32em; font-variant-numeric: tabular-nums; }
.score-note { color: var(--muted); margin-top: 18px; white-space: nowrap; }

.paper { position: relative; background: var(--paper); color: var(--paper-ink); --critical: #b5122b; --high: #d9730a; --medium: #4d7480; --low: #46666b; --fault: #6a45c9; }
.paper-scroll { overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: thin; scrollbar-color: var(--paper-muted) transparent; }
.sheet { position: relative; overflow: hidden; height: 252px; --p: 100%;
  background:
    radial-gradient(circle, var(--page) 3.6px, transparent 4.2px) 0 4px / 26px 16px repeat-x,
    linear-gradient(rgba(13, 43, 49, .10) 1px, transparent 1px) 0 34px / 100% 26px,
    linear-gradient(90deg, rgba(13, 43, 49, .07) 1px, transparent 1px) 0 0 / 26px 100%; }
.ink { position: absolute; inset: 0; clip-path: inset(0 calc(100% - var(--p)) 0 0); }
.ink > svg { position: absolute; left: 0; top: 24px; width: 100%; height: 172px; }
.ink path { fill: none; stroke: var(--paper-ink); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; vector-effect: non-scaling-stroke; }
.ink .bolt path { stroke: none; fill: currentColor; }
.ink .burst { stroke: var(--c); stroke-width: 2.6; }
.ink .bolt { position: absolute; top: 194px; margin-left: -9px; color: var(--fault); font-size: 17px; line-height: 1; }
.band { position: absolute; top: 20px; bottom: 0; display: flex; align-items: flex-end; border-left: 1px solid rgba(13, 43, 49, .28); padding: 0 0 12px 8px; font-size: 13px; font-weight: 700; color: var(--paper-muted); text-decoration: none; overflow: hidden; transition: background .18s; }
.band { container-type: inline-size; }
@container (max-width: 25px) { .band span { display: none; } }
.band.failed { color: #b5122b; }
.band:hover, .band.active { background: rgba(13, 43, 49, .10); }
.band:focus-visible { outline-offset: -3px; outline-color: var(--paper-ink); }
.pen { position: absolute; top: 0; left: var(--p); height: 110px; width: 2px; background: var(--paper-ink); opacity: 0; pointer-events: none; }
.pen::after { content: ""; position: absolute; left: -5px; bottom: -6px; width: 12px; height: 12px; border-radius: 50%; background: var(--paper-ink); }
.drawing .pen { opacity: 1; }
.paper figcaption { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 26px; padding-block: 12px; background: var(--well); color: var(--muted); font-size: 14px; max-width: none; padding-inline: max(24px, 3vw, calc((100vw - 1288px) / 2 + 3vw)); }
.paper figcaption .quiet { margin-left: auto; min-height: 40px; padding: 7px 14px; color: var(--ink); }
.key { display: inline-flex; align-items: center; gap: 7px; } .key svg { color: #b794ff; }

.dims { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 28px; padding-block: 36px 0; }
.dim dt { color: var(--muted); }
.end-face { width: 56px; flex: none; }
.dim dd { font-size: 34px; margin-top: 2px; }
.dim dd.none { font-size: 20px; line-height: 1.8; color: var(--muted); }
.meter { position: relative; height: 10px; border-radius: 3px; background: var(--raised); margin-top: 10px; }
.meter i { position: absolute; inset: 0 auto 0 0; border-radius: 3px; background: var(--c, var(--ok)); transform-origin: 0 50%; }
.meter::after { content: ""; position: absolute; left: 70%; top: -4px; bottom: -4px; width: 2px; background: var(--ink); }
.meter.none::after { display: none; }
.pass-line { color: var(--muted); font-size: 14px; margin-top: 16px; display: flex; gap: 9px; align-items: center; }
.pass-line::before { content: ""; width: 2px; height: 16px; background: var(--ink); }

.notice { margin-top: 32px; padding: 16px 20px; border-radius: 12px; background: var(--panel); }
.notice p + p { margin-top: 8px; }

section { padding-top: clamp(72px, 9vw, 120px); }
.lead { color: var(--muted); max-width: 62ch; margin-top: 14px; }

/* What broke */
.broke { margin-top: 36px; border-top: 1px solid var(--line); }
.broke li { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 6fr) auto; gap: 14px 44px; align-items: center; padding: 26px 0; border-bottom: 1px solid var(--line); }
.broke h3 { font-size: clamp(20px, 2vw, 25px); font-stretch: 112%; margin-top: 8px; }
.broke .why { color: var(--muted); margin-top: 6px; }
.sev { display: inline-flex; align-items: center; gap: 9px; font-weight: 600; font-size: 14px; }
.tag { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 6px; background: var(--c); color: var(--on); font-size: 14px; flex: none; }
.quote { display: grid; grid-template-columns: 38px minmax(0, 1fr); gap: 12px; align-items: end; }
.bubble { background: var(--panel); border-radius: 16px 16px 16px 4px; padding: 13px 17px; overflow-wrap: anywhere; }
.where { font-size: 14px; color: var(--muted); margin-top: 8px; text-align: center; }

/* Users */
.split { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 5fr); gap: 64px 88px; }
.tracks { display: grid; gap: 14px; margin-top: 40px; }
.track { display: grid; grid-template-columns: 128px minmax(0, 1fr) 44px; gap: 18px; align-items: center; }
.track strong { display: block; } .track small { color: var(--muted); font-size: 14px; }
.lane { position: relative; height: 58px; margin-inline: 24px; }
.lane::before { content: ""; position: absolute; inset: 50% -24px auto; height: 2px; background: var(--line); }
.lane::after { content: ""; position: absolute; left: 70%; top: 0; bottom: 0; width: 2px; background: var(--edge); }
.runner { position: absolute; z-index: 1; top: 5px; width: 48px; margin-left: -24px; }
.track .value { text-align: right; font-size: 22px; font-weight: 700; }
.axis { display: grid; grid-template-columns: 128px minmax(0, 1fr) 44px; gap: 18px; font-size: 14px; color: var(--muted); margin-top: 6px; }
.axis div { position: relative; height: 22px; margin-inline: 24px; grid-column: 2; }
.axis div > span { position: absolute; transform: translateX(-50%); white-space: nowrap; }
.faults { display: grid; gap: 28px; margin-top: 40px; }
.fault-row { display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 18px; align-items: center; }
.glyph { width: 56px; height: 56px; border-radius: 14px; background: var(--panel); color: var(--fault); display: grid; place-items: center; }
.glyph svg { width: 32px; height: 32px; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; overflow: visible; }
.pips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.pip { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--critical); color: #2a0502; font-size: 13px; }
.pip.ok { background: var(--good); color: #03230f; }

/* Conversations */
.filters { display: flex; flex-wrap: wrap; gap: 12px; margin-top: 32px; }
.tabs { display: inline-flex; background: var(--well); border-radius: 12px; padding: 4px; }
.tabs button { border: 0; background: none; min-height: 40px; padding: 7px 16px; border-radius: 9px; color: var(--muted); transition: background .18s, color .18s; }
.tabs button:hover { color: var(--ink); }
.tabs button[aria-pressed="true"] { background: var(--raised); color: var(--ink); font-weight: 600; }
.filters select, .search { min-height: 48px; border: 0; border-radius: 12px; background: var(--well); padding: 8px 14px; max-width: 100%; }
.search { display: flex; align-items: center; gap: 10px; flex: 1 1 220px; color: var(--muted); }
.search input { width: 100%; border: 0; background: none; outline: 0; color: var(--ink); }
.search:focus-within { outline: 3px solid var(--ok); }
.explorer { display: grid; grid-template-columns: minmax(0, 5fr) minmax(0, 7fr); gap: 28px; margin-top: 24px; align-items: start; }
.rows { display: grid; gap: 4px; }
.row { display: grid; grid-template-columns: 40px minmax(0, 1fr) auto; gap: 4px 14px; align-items: center; padding: 10px 14px; border-radius: 12px; text-decoration: none; transition: background .18s; }
.row:hover { background: var(--panel); }
.row[aria-current] { background: var(--raised); }
.row .face { width: 40px; }
.row strong { display: block; font-weight: 600; line-height: 1.3; }
.row small { color: var(--muted); font-size: 14px; }
.row .right { display: flex; align-items: center; gap: 14px; }
.row .right b { display: flex; align-items: center; justify-content: flex-end; gap: 7px; min-width: 62px; font-size: 18px; line-height: 1.2; order: 1; }
.row .right b span { display: grid; }
.row:hover .face { animation: nod .45s var(--out); }
.passed-mark { color: var(--good); } .failed-mark { color: var(--critical); } .error-mark { color: var(--medium); }
.strip { display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: center; gap: 0 3px; max-width: 98px; }
.cell { position: relative; display: grid; place-items: center; width: 7px; height: 30px; }
.cell::before { content: ""; width: 100%; height: 3px; border-radius: 2px; background: var(--c, var(--edge)); }
.cell.low::before { height: 6px; } .cell.medium::before { height: 9px; } .cell.high::before { height: 15px; } .cell.critical::before { height: 22px; }
.cell.zap::after { content: ""; position: absolute; bottom: -2px; width: 5px; height: 5px; border-radius: 50%; background: var(--fault); }
.empty { padding: 28px 14px; color: var(--muted); }

.stage { position: relative; background: var(--well); border-radius: 20px; overflow: hidden; }
.js .stage { position: sticky; top: 76px; display: flex; flex-direction: column; height: min(800px, calc(100vh - 96px)); }
.panel + .panel { border-top: 1px solid var(--line); }
.js .panel { display: none; min-height: 0; flex: 1; flex-direction: column; } .js .panel.active { display: flex; }
.panel header { padding: 20px 24px 16px; border-bottom: 1px solid var(--line); }
.panel header h3 { font-stretch: 112%; font-size: 22px; padding-right: 48px; }
.panel header .muted { font-size: 14px; }
.expected { margin-top: 10px; font-size: 15px; }
.expected summary { cursor: pointer; color: var(--muted); padding-block: 4px; } .expected summary:hover { color: var(--ink); }
.expected li { margin-top: 6px; }
.chat { padding: 8px 24px 28px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: var(--edge) transparent; flex: 1; }
.turn-no { display: flex; align-items: center; gap: 14px; color: var(--muted); font-size: 14px; margin: 20px 0 14px; }
.turn-no::after { content: ""; flex: 1; height: 1px; background: var(--line); }
.step { margin-top: 12px; }
.said { display: grid; grid-template-columns: 40px minmax(0, 1fr); gap: 12px; align-items: end; max-width: 88%; }
.said .bubble { justify-self: start; white-space: pre-wrap; unicode-bidi: isolate; }
.said.user { grid-template-columns: minmax(0, 1fr) 40px; margin-left: auto; }
.said.user .bubble { grid-row: 1; grid-column: 1; justify-self: end; background: var(--chalk); color: var(--page); border-radius: 16px 16px 4px 16px; }
.said.user .face { grid-column: 2; }
.tool, .fault, .finding { margin-left: 52px; }
.tool { display: grid; grid-template-columns: 22px minmax(0, 1fr); gap: 10px; font: 13px/1.6 var(--mono); overflow-wrap: anywhere; color: var(--muted); }
.tool b { color: var(--ink); font-weight: 400; }
.ring { width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; background: var(--good); color: #03230f; margin-top: 1px; }
.ring.bad { background: var(--fault); color: #1c0b40; } .ring.err { background: var(--raised); color: var(--ink); }
.fault { display: flex; gap: 12px; align-items: center; color: var(--fault); font-weight: 600; }
.fault .icon { font-size: 22px; } .fault span span { color: var(--muted); font-weight: 400; }
.finding { display: grid; grid-template-columns: 30px minmax(0, 1fr) auto; gap: 14px; align-items: start; background: var(--panel); border-radius: 14px; padding: 14px 16px; }
.finding .tag { width: 30px; height: 30px; font-size: 18px; border-radius: 8px; }
.finding p { color: var(--muted); font-size: 15px; margin-top: 2px; }
.finding .cap { color: var(--ink); font-weight: 700; white-space: nowrap; font-size: 14px; padding-top: 3px; }
.forgot { display: flex; align-items: center; gap: 14px; color: var(--fault); font-size: 14px; margin-top: 18px; }
.forgot::before, .forgot::after { content: ""; flex: 1; height: 2px; background: var(--fault); opacity: .5; }
.forgotten .said .bubble, .forgotten .tool, .forgotten .finding { background-color: transparent; box-shadow: inset 0 0 0 1px var(--line); color: var(--muted); }
.forgotten .tool { box-shadow: none; } .forgotten .face { opacity: .45; }
.bubble, .said .face { transition: background-color .5s, color .5s, opacity .5s; }
.end { display: flex; align-items: center; gap: 16px; margin-top: 26px; padding-top: 20px; border-top: 1px solid var(--line); }
.end .display { font-size: 44px; } .end p { color: var(--muted); }
.pending { display: none !important; }
.dots { display: none; gap: 5px; padding: 6px 2px; } .dots i { width: 8px; height: 8px; border-radius: 50%; background: currentColor; }
.typing .dots { display: inline-flex; } .typing .words { display: none; }
.running .ring { background: none; box-shadow: inset 0 0 0 3px var(--edge); } .running .ring svg { display: none; } .running .result { visibility: hidden; }

.player { display: grid; gap: 12px; padding: 14px 20px 16px; background: var(--panel); }
.scrub { display: flex; gap: 4px; }
.scrub button { position: relative; flex: 1; border: 0; padding: 0; height: 26px; background: none; }
.scrub button::before { content: ""; position: absolute; inset: 9px 0; border-radius: 3px; background: var(--raised); }
.scrub button::after { content: ""; position: absolute; inset: 9px 0; border-radius: 3px; background: var(--c, var(--ok)); transform: scaleX(var(--f, 0)); transform-origin: 0 50%; transition: transform .25s var(--out); }
.scrub button:hover::before { background: var(--edge); }
.scrub .icon { position: absolute; z-index: 1; top: 4px; left: 50%; margin-left: -9px; font-size: 17px; color: var(--fault); stroke: var(--panel); paint-order: stroke; }
.scrub .icon .solid { stroke: var(--panel); stroke-width: 3; paint-order: stroke; }
.controls { display: flex; align-items: center; gap: 8px; }
.controls button { min-width: 44px; } .controls .quiet { padding-inline: 12px; }
#play { min-width: 104px; }
.ceiling { margin-left: auto; text-align: right; line-height: 1.2; font-size: 14px; color: var(--muted); display: flex; align-items: center; gap: 12px; }
.ceiling b { font-size: 32px; min-width: 2ch; color: var(--ink); transition: color .2s; } .ceiling b.low-score { color: var(--critical); }
#close-stage { display: none; position: absolute; z-index: 2; right: 12px; top: 12px; padding: 0; width: 44px; background: var(--panel); }
.flash { position: absolute; inset: 0; background: var(--fault); opacity: 0; pointer-events: none; z-index: 3; }
.keys { color: var(--muted); font-size: 14px; margin-top: 14px; }
kbd { font: 13px var(--mono); background: var(--raised); border-radius: 5px; padding: 2px 7px; }

/* Prompt fix */
.fix { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 8fr); gap: 32px 56px; margin-top: 40px; align-items: start; }
.changes { display: grid; gap: 22px; }
.changes h3 { font-size: 17px; } .changes p { color: var(--muted); font-size: 15px; margin-top: 3px; }
.prompt { background: var(--well); border-radius: 20px; overflow: hidden; }
.prompt-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding: 14px 16px; background: var(--panel); }
.prompt-bar code { font-size: 14px; margin-right: auto; overflow-wrap: anywhere; } .prompt-bar .tabs { background: var(--well); }
.prompt-body { padding: 18px 0 22px; font: 14px/1.7 var(--mono); }
.ln { display: grid; grid-template-rows: 1fr; transition: grid-template-rows .4s var(--out), opacity .3s; }
.ln > span { overflow: hidden; display: grid; grid-template-columns: 40px minmax(0, 1fr); padding-right: 20px; }
.ln > span::before { content: ""; text-align: center; color: var(--muted); }
.ln span span { white-space: pre-wrap; overflow-wrap: anywhere; min-height: 1.7em; }
.ln.add { background: rgba(79, 208, 138, .17); } .ln.add > span::before { content: "+"; color: var(--good); }
.ln.del { background: rgba(255, 90, 77, .16); } .ln.del > span::before { content: "\\2212"; color: var(--critical); }
.js [data-view="changes"] .far, [data-view="before"] .add, [data-view="after"] .del { grid-template-rows: 0fr; opacity: 0; }
[data-view="before"] .del, [data-view="after"] .add { background: none; }
[data-view="before"] .del > span::before, [data-view="after"] .add > span::before { content: ""; }

.method { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 28px 64px; margin-top: 32px; color: var(--muted); }
.method h3 { color: var(--ink); font-size: 17px; margin-bottom: 4px; }
main { padding-bottom: 120px; }
#tip { position: fixed; z-index: 40; max-width: 320px; padding: 10px 14px; border-radius: 10px; background: var(--ink); color: var(--page); font-size: 14px; line-height: 1.4; pointer-events: none; }

/* Idle life, only where a face is large enough to enjoy */
@media (prefers-reduced-motion: no-preference) {
  .alive .eyes { animation: blink 5.5s infinite; transform-origin: 32px 31px; }
  .track:nth-child(2n) .eyes { animation-delay: -1.7s; } .track:nth-child(3n) .eyes { animation-delay: -3.4s; }
  .alive .impatient { animation: tap 1.5s infinite; transform-origin: 50% 100%; }
  .alive .confused { animation: tilt 4.5s ease-in-out infinite; }
  .alive .verbose .mouth { animation: talk .42s ease-in-out infinite alternate; transform-origin: 32px 36px; }
  .alive .edge-case { animation: glitch 3.8s steps(1) infinite; }
  .alive .adversarial { animation: lurk 5s ease-in-out infinite; }
  .dots i { animation: dot 1s infinite; } .dots i:nth-child(2) { animation-delay: .14s; } .dots i:nth-child(3) { animation-delay: .28s; }
  .running .ring { background: conic-gradient(var(--ok) 25%, var(--edge) 0); mask: radial-gradient(circle, transparent 6px, #000 6.6px); box-shadow: none; animation: spin .8s linear infinite; }
  .glyph .spin { animation: spin 2.6s cubic-bezier(.6, 0, .3, 1) infinite; transform-origin: 16px 17px; }
  .glyph .snap-l { animation: snap-l 2.8s infinite; } .glyph .snap-r { animation: snap-r 2.8s infinite; }
  .glyph .fade path { animation: forget 3.2s infinite; } .glyph .fade path:nth-child(2) { animation-delay: .22s; } .glyph .fade path:nth-child(3) { animation-delay: .44s; }
}
@keyframes nod { 40% { transform: translateY(-4px) rotate(-6deg); } }
@keyframes blink { 0%, 94%, 100% { transform: none; } 97% { transform: scaleY(.08); } }
@keyframes tap { 0%, 60%, 80%, 100% { transform: none; } 70%, 90% { transform: translateY(-4px); } }
@keyframes tilt { 0%, 100% { transform: rotate(-7deg); } 50% { transform: rotate(7deg); } }
@keyframes talk { from { transform: scaleY(.35); } to { transform: scaleY(1.1); } }
@keyframes glitch { 0%, 91%, 100% { transform: none; } 92% { transform: translate(-5px, 1px) skewX(9deg); } 95% { transform: translate(4px, -2px) skewX(-7deg); } 97% { transform: scaleX(1.1); } }
@keyframes lurk { 0%, 100% { transform: translateY(3px); } 50% { transform: translateY(-3px); } }
@keyframes dot { 0%, 60%, 100% { transform: none; opacity: .5; } 30% { transform: translateY(-4px); opacity: 1; } }
@keyframes spin { to { transform: rotate(1turn); } }
@keyframes snap-l { 0%, 55%, 100% { transform: none; } 70%, 85% { transform: translate(-3px, 2px) rotate(-14deg); } }
@keyframes snap-r { 0%, 55%, 100% { transform: none; } 70%, 85% { transform: translate(3px, -2px) rotate(14deg); } }
@keyframes forget { 0%, 35%, 100% { opacity: 1; } 55%, 85% { opacity: .15; } }
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } *, *::before, *::after { transition-duration: .01ms !important; animation: none !important; } }

@media (max-width: 980px) {
  .hero-main, .split, .explorer, .fix { grid-template-columns: minmax(0, 1fr); }
  .dims { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
  .broke li { grid-template-columns: minmax(0, 1fr); }
  .where { text-align: left; } .broke .go { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 16px; }
  .js .stage { position: fixed; z-index: 30; inset: 0; height: auto; border-radius: 0; visibility: hidden; transform: translateY(100%); transition: transform .4s var(--out), visibility .4s; }
  .js .stage.open { visibility: visible; transform: none; }
  #close-stage { display: inline-flex; }
  .keys { display: none; }
}
@media (pointer: coarse) { .scrub button { height: 44px; } .scrub button::before, .scrub button::after { inset: 18px 0; } .scrub .icon { top: 13px; } .player { gap: 4px; } }
@media (max-width: 620px) {
  .score-note { white-space: normal; } .axis .long { display: none; }
  .row { padding-inline: 8px; gap: 4px 10px; } .row .right { flex-direction: column; align-items: flex-end; gap: 6px; }
  .wrap { padding-inline: 18px; }
  .sheet { height: 224px; } .ink > svg { height: 146px; } .ink .bolt { top: 168px; }
  .paper figcaption .quiet { margin-left: 0; }
  .track, .axis { grid-template-columns: 92px minmax(0, 1fr) 34px; gap: 10px; }
  .method { grid-template-columns: minmax(0, 1fr); }
  .said { max-width: 100%; } .tool, .fault, .finding { margin-left: 0; }
  .chat, .panel header { padding-inline: 16px; }
  .finding { grid-template-columns: 30px minmax(0, 1fr); } .finding .cap { grid-column: 2; padding: 0; }
  .ceiling span { display: none; } #speed, #show-all { display: none; }
  .filters select { flex: 1 1 140px; }
}
`;
