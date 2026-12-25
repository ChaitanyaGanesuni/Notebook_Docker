/** Static CSS and JS for the scorecard. Kept apart from the markup so each file stays readable. */

export const STYLES = `
:root {
  color-scheme: dark;
  --page: #0b0b0b; --surface: #191919; --raised: #232323;
  --ink: #efefef; --muted: #9c9c9c; --line: #303030; --edge: #474747;
  --accent: #338ced; --accent-track: #17304a;
  --good: #0aac23; --warning: #fbb315; --serious: #f18a59; --critical: #dc3c3d;
  --warning-track: #40310d; --critical-track: #431c1c;
  --sans: system-ui, -apple-system, "Segoe UI", sans-serif;
  --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body { margin: 0; background: var(--page); color: var(--ink); font: 15px/1.55 var(--sans); }
main, .top { max-width: 1080px; margin: 0 auto; padding: 0 24px; }
main { padding-bottom: 96px; }
h1, h2, h3, p, ol, ul, dl, dd { margin: 0; padding: 0; }
h1 { font-size: 26px; line-height: 1.25; font-weight: 650; letter-spacing: -0.01em; text-wrap: balance; }
h2 { font-size: 19px; font-weight: 650; letter-spacing: -0.005em; }
h3 { font-size: 15px; font-weight: 600; }
a { color: inherit; text-underline-offset: 3px; text-decoration-color: var(--edge); }
a:hover { text-decoration-color: currentColor; }
button, select { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
code, pre { font-family: var(--mono); font-size: 13px; }
svg.icon { width: 1em; height: 1em; flex: none; fill: none; stroke: currentColor; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; }
svg.icon.solid { fill: currentColor; stroke: none; }
.muted { color: var(--muted); }
.num { font-variant-numeric: tabular-nums; }

.top { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 24px; padding-top: 20px; font-size: 13px; color: var(--muted); }
.top strong { color: var(--ink); font-weight: 600; }
section { margin-top: 64px; }
.section-head { margin-bottom: 20px; }
.section-head p { color: var(--muted); max-width: 68ch; margin-top: 4px; }

.hero { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 32px 72px; margin-top: 48px; align-items: end; }
.hero-about p { color: var(--muted); margin-top: 8px; max-width: 56ch; }
.score { display: flex; align-items: baseline; gap: 12px; margin-top: 32px; }
.score b { font-size: 104px; line-height: 0.9; font-weight: 650; letter-spacing: -0.04em; }
.score span { color: var(--muted); font-size: 17px; }
.verdict { margin-top: 20px; font-size: 17px; line-height: 1.45; max-width: 44ch; }
.meters { display: grid; gap: 18px; }
.meter-row { display: grid; grid-template-columns: 1fr auto; gap: 6px 16px; }
.meter-row dd { grid-column: auto; }
.meter-row .note { color: var(--muted); font-weight: 400; margin-left: 8px; font-size: 13px; }
.meter { grid-column: 1 / -1; position: relative; height: 8px; border-radius: 4px; background: var(--accent-track); }
.meter i { position: absolute; inset: 0 auto 0 0; border-radius: 0 4px 4px 0; background: var(--accent); }
.meter i.full { border-radius: 4px; }
.meter.line::after { content: ""; position: absolute; left: 70%; top: -3px; bottom: -3px; width: 2px; background: var(--ink); opacity: 0.55; }
.meter.warn { background: var(--warning-track); } .meter.warn i { background: var(--warning); }
.meter.bad { background: var(--critical-track); } .meter.bad i { background: var(--critical); }
.meter.none { background: var(--raised); }
.meter-key { color: var(--muted); font-size: 13px; display: flex; align-items: center; gap: 8px; }
.meter-key::before { content: ""; width: 2px; height: 14px; background: var(--ink); opacity: 0.55; }

.notice { margin-top: 32px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 8px; background: var(--surface); display: flex; gap: 12px; }
.notice svg { margin-top: 4px; color: var(--warning); }
.notice p + p { margin-top: 6px; }

.failures { list-style: none; border-top: 1px solid var(--line); }
.failures li { display: grid; grid-template-columns: 104px minmax(0, 1fr) minmax(120px, auto); gap: 4px 20px; padding: 18px 0; border-bottom: 1px solid var(--line); }
.failures .example { grid-column: 2; max-width: 68ch; overflow-wrap: anywhere; }
.failures blockquote { margin: 4px 0 0; color: var(--muted); }
.failures .where { text-align: right; font-size: 13px; color: var(--muted); }
.sev { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; }
.sev::before { content: ""; width: 10px; height: 10px; border-radius: 3px; background: var(--c); }
.critical { --c: var(--critical); --on: #fff; } .high { --c: var(--serious); --on: #0b0b0b; }
.medium { --c: var(--warning); --on: #0b0b0b; } .low { --c: var(--edge); --on: #fff; }

.split { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 48px 72px; }
.split .meters { margin-top: 20px; }

.filters { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 14px; }
.tabs { display: inline-flex; border: 1px solid var(--line); border-radius: 8px; overflow: hidden; }
.tabs button { border: 0; background: none; padding: 7px 14px; color: var(--muted); cursor: pointer; }
.tabs button + button { border-left: 1px solid var(--line); }
.tabs button:hover { color: var(--ink); }
.tabs button[aria-pressed="true"] { background: var(--raised); color: var(--ink); }
select { background: var(--page); border: 1px solid var(--line); border-radius: 8px; padding: 7px 10px; max-width: 100%; }
.legend { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 13px; color: var(--muted); margin-bottom: 14px; }
.legend span { display: inline-flex; align-items: center; gap: 7px; }
.legend .cell { width: 16px; height: 16px; font-size: 9px; }

.runs { border: 1px solid var(--line); border-radius: 10px; background: var(--surface); }
.run + .run { border-top: 1px solid var(--line); }
.run-head { display: grid; grid-template-columns: minmax(0, 1fr) auto 44px; align-items: center; gap: 8px 20px; padding-right: 20px; }
.run-toggle { display: grid; grid-template-columns: 20px 34px minmax(0, 1fr); gap: 2px 10px; align-items: baseline; width: 100%; border: 0; background: none; text-align: left; padding: 14px 0 14px 20px; cursor: pointer; }
.run-toggle:hover .run-title { text-decoration: underline; text-decoration-color: var(--edge); text-underline-offset: 3px; }
.run-toggle > svg { align-self: center; }
.run-meta { grid-column: 3; color: var(--muted); font-size: 13px; }
.passed { color: var(--good); } .failed { color: var(--critical); } .error { color: var(--warning); }
.run-score { text-align: right; font-weight: 600; }
.strip { display: flex; flex-wrap: wrap; gap: 6px; justify-content: flex-end; max-width: 336px; }
.cell { position: relative; display: grid; place-items: center; width: 24px; height: 24px; border-radius: 5px; background: var(--c, #2f2f2f); color: var(--on, var(--muted)); font-size: 13px; text-decoration: none; }
a.cell:hover { box-shadow: 0 0 0 2px var(--surface), 0 0 0 4px var(--edge); }
.bolt { position: absolute; top: -6px; right: -6px; width: 15px; height: 15px; border-radius: 50%; display: grid; place-items: center; background: var(--surface); color: var(--ink); font-size: 11px; }
.legend .bolt { position: static; background: none; }
.js .run-body { display: none; } .js .run.open .run-body { display: block; }
.run-body { border-top: 1px solid var(--line); padding: 20px 20px 28px; background: var(--page); }
.run:last-child .run-body { border-radius: 0 0 10px 10px; }
.facts { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 6px 20px; max-width: 86ch; }
.facts dt { color: var(--muted); }
.facts ul { list-style: none; }
.turn { display: grid; grid-template-columns: 140px minmax(0, 1fr); gap: 10px 20px; padding-top: 24px; margin-top: 24px; border-top: 1px solid var(--line); scroll-margin-top: 16px; }
.turn > .turn-no { grid-column: 1 / -1; color: var(--muted); font-size: 13px; }
.turn:target .turn-no { color: var(--ink); }
.who { color: var(--muted); }
.say { white-space: pre-wrap; overflow-wrap: anywhere; max-width: 72ch; unicode-bidi: isolate; }
.tool { font-family: var(--mono); font-size: 13px; overflow-wrap: anywhere; }
.tool .result { color: var(--muted); display: block; }
.fault, .finding { grid-column: 2; display: grid; grid-template-columns: 18px minmax(0, 1fr); gap: 10px; max-width: 78ch; }
.fault svg { margin-top: 4px; }
.finding { background: var(--surface); border-radius: 8px; padding: 12px 14px; }
.finding .mark { width: 18px; height: 18px; border-radius: 4px; background: var(--c); color: var(--on); display: grid; place-items: center; font-size: 11px; margin-top: 2px; }
.finding p { color: var(--muted); }
.empty { padding: 32px 20px; color: var(--muted); }

.changes { display: grid; gap: 14px; margin-bottom: 24px; padding-left: 20px; max-width: 78ch; }
.changes p { color: var(--muted); }
.diff-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; border: 1px solid var(--line); border-bottom: 0; border-radius: 10px 10px 0 0; padding: 10px 10px 10px 16px; background: var(--surface); }
.diff-bar code { margin-right: auto; overflow-wrap: anywhere; }
.action { border: 1px solid var(--edge); background: var(--raised); border-radius: 7px; padding: 5px 12px; cursor: pointer; }
.action:hover { border-color: var(--muted); }
.diff { margin: 0; border: 1px solid var(--line); border-radius: 0 0 10px 10px; padding: 12px 0; overflow-x: auto; line-height: 1.65; }
.diff span { display: block; padding: 0 16px; white-space: pre-wrap; overflow-wrap: anywhere; min-height: 1.65em; }
.diff .add { background: rgba(10, 172, 35, 0.16); } .diff .del { background: rgba(220, 60, 61, 0.18); } .diff .meta { color: var(--muted); }

.method { display: grid; gap: 10px; color: var(--muted); max-width: 74ch; }
.method strong { color: var(--ink); font-weight: 600; }
#tip { position: fixed; z-index: 10; max-width: 300px; padding: 8px 11px; border-radius: 7px; background: var(--raised); border: 1px solid var(--edge); font-size: 13px; pointer-events: none; }
[hidden] { display: none !important; }

@media (max-width: 760px) {
  main, .top { padding-left: 16px; padding-right: 16px; }
  .hero, .split { grid-template-columns: minmax(0, 1fr); }
  .score b { font-size: 84px; }
  .failures li { grid-template-columns: minmax(0, 1fr) auto; }
  .failures h3, .failures .example { grid-column: 1 / -1; }
  .failures .where { grid-column: 2; grid-row: 1; }
  .run-head { grid-template-columns: minmax(0, 1fr) auto; padding-right: 16px; }
  .run-toggle { padding: 14px 0 4px 16px; }
  .strip { grid-column: 1 / -1; grid-row: 2; justify-content: flex-start; padding: 4px 0 14px 80px; max-width: none; }
  .run-body { padding: 16px; }
  .facts, .turn { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .facts dd { margin-bottom: 8px; }
  .fault, .finding { grid-column: 1; margin-top: 8px; }
  .who { margin-top: 8px; font-size: 13px; }
}
@media (prefers-reduced-motion: reduce) { html { scroll-behavior: auto; } }
`;

export const SCRIPT = `
(() => {
  const $ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const runs = $('.run');
  const setOpen = (run, open) => {
    run.classList.toggle('open', open);
    run.querySelector('.run-toggle').setAttribute('aria-expanded', String(open));
  };
  runs.forEach((run) => run.querySelector('.run-toggle').addEventListener('click', () => setOpen(run, !run.classList.contains('open'))));

  const filters = { status: 'all', persona: 'all', fault: 'all', failure: 'all' };
  const apply = () => {
    let shown = 0;
    runs.forEach((run) => {
      const match = Object.entries(filters).every(([key, value]) => value === 'all' || (run.dataset[key] || '').split(' ').includes(value));
      run.hidden = !match;
      if (match) shown += 1;
    });
    const empty = document.getElementById('no-match');
    if (empty) empty.hidden = shown > 0;
  };
  const tabs = $('.tabs button');
  const setStatus = (value) => {
    filters.status = value;
    tabs.forEach((tab) => tab.setAttribute('aria-pressed', String(tab.dataset.value === value)));
  };
  tabs.forEach((tab) => tab.addEventListener('click', () => { setStatus(tab.dataset.value); apply(); }));
  const selects = $('.filters select');
  selects.forEach((select) => select.addEventListener('change', () => { filters[select.name] = select.value; apply(); }));
  selects.forEach((select) => { select.value = 'all'; });

  const reveal = () => {
    const target = document.getElementById(decodeURIComponent(location.hash.slice(1)));
    const run = target && target.closest('.run');
    if (!run) return;
    if (run.hidden) {
      setStatus('all');
      selects.forEach((select) => { select.value = 'all'; filters[select.name] = 'all'; });
      apply();
    }
    setOpen(run, true);
    target.scrollIntoView();
  };
  addEventListener('hashchange', reveal);
  $('a[href^="#S"]').forEach((link) => link.addEventListener('click', () => { if (link.hash === location.hash) reveal(); }));
  reveal();

  const tip = document.getElementById('tip');
  const show = (event) => {
    const source = event.target.closest && event.target.closest('[data-tip]');
    if (!source) { tip.hidden = true; return; }
    tip.textContent = source.dataset.tip;
    tip.hidden = false;
    const at = source.getBoundingClientRect();
    const size = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - size.width - 8, at.left + at.width / 2 - size.width / 2)) + 'px';
    tip.style.top = (at.top - size.height - 10 > 0 ? at.top - size.height - 10 : at.bottom + 10) + 'px';
  };
  addEventListener('mouseover', show);
  addEventListener('focusin', show);
  addEventListener('scroll', () => { tip.hidden = true; }, { passive: true });

  const diff = document.getElementById('diff-source');
  const copy = document.getElementById('copy-diff');
  if (copy) copy.addEventListener('click', async () => {
    const label = copy.textContent;
    try {
      await navigator.clipboard.writeText(diff.content.textContent);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copy failed, use Download';
    }
    setTimeout(() => { copy.textContent = label; }, 1800);
  });
  const download = document.getElementById('download-diff');
  if (download) download.addEventListener('click', () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([diff.content.textContent], { type: 'text/plain' }));
    link.download = 'system-prompt.patch';
    link.click();
    URL.revokeObjectURL(link.href);
  });
})();
`;
