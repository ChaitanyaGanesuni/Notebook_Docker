/**
 * Runs in the report. It only hides, reveals, and moves what the server already rendered and
 * escaped, and writes text with textContent, so transcripts can never turn into markup here.
 *
 * Every animation starts from or ends at the resting state of the page, so nothing is lost if one
 * is cut short, and `still` (prefers-reduced-motion) skips all of them.
 */
export const SCRIPT = String.raw`{
const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 980px)');
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const OUT = 'cubic-bezier(.2,.8,.2,1)';
const STAMP = 'cubic-bezier(.3,1.5,.5,1)';
const move = (element, frames, options) => (still || !element ? null : element.animate(frames, { duration: 400, easing: OUT, ...options }));

/* Numbers roll to their value. The last call wins. */
const rolling = new WeakMap();
function roll(element, to, duration = 420) {
  const from = Number(element.textContent);
  rolling.set(element, to);
  if (still || !Number.isFinite(from) || from === to || element.textContent === '') { element.textContent = to; return; }
  const start = performance.now();
  const frame = (now) => {
    if (rolling.get(element) !== to) return;
    const done = clamp((now - start) / duration, 0, 1);
    element.textContent = Math.round(from + (to - from) * (1 - (1 - done) ** 3));
    if (done < 1) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/* ---- Tooltip ---- */
const tip = $('#tip');
function showTip(target, x, y) {
  tip.textContent = target.dataset.tip;
  tip.hidden = false;
  const box = tip.getBoundingClientRect();
  tip.style.left = clamp(x - box.width / 2, 8, innerWidth - box.width - 8) + 'px';
  tip.style.top = (y - box.height - 16 < 8 ? y + 24 : y - box.height - 16) + 'px';
}
document.addEventListener('pointermove', (event) => {
  const target = event.pointerType === 'mouse' && event.target.closest('[data-tip]');
  if (target) showTip(target, event.clientX, event.clientY); else tip.hidden = true;
});
document.addEventListener('focusin', (event) => {
  const target = event.target.closest('[data-tip]');
  if (!target || !target.matches(':focus-visible')) { tip.hidden = true; return; }
  const box = target.getBoundingClientRect();
  showTip(target, box.left + box.width / 2, box.top + 30);
});
document.addEventListener('scroll', () => { tip.hidden = true; }, { passive: true, capture: true });

/* ---- The run, drawn as it happened ---- */
const paper = $('.paper');
const sheet = $('.sheet');
const scoreText = $('#score');
const bot = $('#bot');
const marks = JSON.parse(paper.dataset.marks);
const hits = JSON.parse(paper.dataset.hits);
const finalScore = scoreText.dataset.final;
const finalMood = bot.dataset.mood;
let drawing = 0;

function drawRun() {
  if (still || marks.length === 0 || finalScore === '') return;
  const id = ++drawing;
  const scroller = $('.paper-scroll');
  const hidden = scroller.scrollWidth - scroller.clientWidth;
  const duration = clamp(1800 + marks.length * 110, 2200, 5200);
  const start = performance.now();
  let hit = 0;
  let mark = -1;
  let upset = 0;
  scoreText.textContent = marks.find(({ score }) => score !== null).score;
  bot.dataset.mood = 'good';
  paper.classList.add('drawing');
  const frame = (now) => {
    if (id !== drawing) return;
    const done = clamp((now - start) / duration, 0, 1);
    sheet.style.setProperty('--p', done * 100 + '%');
    if (hidden > 0) scroller.scrollLeft = clamp(done * scroller.scrollWidth - scroller.clientWidth * 0.7, 0, hidden);
    while (hit < hits.length && hits[hit].at <= done) {
      const { severity } = hits[hit++];
      if (severity === 'critical' || severity === 'high') {
        upset = now + 420;
        const size = severity === 'critical' ? 11 : 5;
        move(scoreText, [{ transform: 'none' }, { transform: 'translate(' + -size + 'px,' + size / 2 + 'px) rotate(-1.5deg)' }, { transform: 'translate(' + size + 'px,' + -size / 3 + 'px) rotate(1deg)' }, { transform: 'none' }], { duration: 260, easing: 'linear' });
        move(bot, [{ transform: 'none' }, { transform: 'rotate(' + (hit % 2 ? -7 : 7) + 'deg) translateY(4px)' }, { transform: 'none' }], { duration: 320 });
      }
    }
    while (mark + 1 < marks.length && marks[mark + 1].at <= done + 0.0005) {
      mark += 1;
      if (marks[mark].score !== null) roll(scoreText, marks[mark].score, 260);
    }
    bot.dataset.mood = now < upset ? 'broken' : mark >= 0 && marks[mark].score !== null && marks[mark].score < 70 ? 'worried' : 'good';
    if (done < 1) { requestAnimationFrame(frame); return; }
    paper.classList.remove('drawing');
    sheet.style.removeProperty('--p');
    if (hidden > 0) scroller.scrollTo({ left: 0, behavior: 'smooth' });
    roll(scoreText, Number(finalScore), 200);
    setTimeout(() => { if (id === drawing) bot.dataset.mood = finalMood; }, 420);
    move(scoreText, [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], { duration: 520 });
  };
  sheet.style.setProperty('--p', '0%');
  requestAnimationFrame(frame);
}
$('#replay-run').addEventListener('click', () => {
  if (still) return;
  if (scoreText.getBoundingClientRect().bottom < 0) scrollTo({ top: 0, behavior: 'smooth' });
  drawRun();
});
if (still) $('#replay-run').hidden = true;

/* The agent keeps an eye on the pointer. */
if (!still) $('.hero').addEventListener('pointermove', (event) => {
  const box = bot.getBoundingClientRect();
  const x = event.clientX - box.left - box.width / 2;
  const y = event.clientY - box.top - box.height / 2;
  const reach = Math.hypot(x, y) || 1;
  const pull = Math.min(1, reach / 160);
  bot.style.setProperty('--look-x', (x / reach) * pull * 5 + 'px');
  bot.style.setProperty('--look-y', (y / reach) * pull * 3.5 + 'px');
}, { passive: true });

/* ---- Things that move once, when they first come into view ---- */
const entrances = {
  meter: (element, index) => move(element, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 900, delay: index * 90, fill: 'backwards' }),
  runner: (element, index) => move(element, [{ left: '0%' }, { left: element.style.left }], { duration: 1300, delay: index * 120, fill: 'backwards', easing: 'cubic-bezier(.35,0,.15,1)' }),
  pip: (element, index) => move(element, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 380, delay: index * 110, fill: 'backwards', easing: STAMP }),
  sev: (element, index) => move(element, [{ transform: 'scale(2.2) rotate(-24deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, delay: index * 90, fill: 'backwards', easing: STAMP }),
  line: (element, index) => move(element, [{ transform: 'translateX(-18px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, delay: Math.min(index * 45, 900), fill: 'backwards' }),
};
const enter = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (!isIntersecting) continue;
    enter.unobserve(target);
    $$('[data-enter]', target).forEach((element, index) => entrances[element.dataset.enter](element, index));
  }
}, { threshold: 0.25 });
$$('.enters').forEach((element) => enter.observe(element));

/* ---- Bar and section links ---- */
const bar = $('.bar');
new IntersectionObserver(([entry]) => bar.classList.toggle('on', !entry.isIntersecting && entry.boundingClientRect.bottom < 0)).observe($('.hero-main'));
const links = $$('.bar nav a');
const sections = links.map((link) => document.getElementById(link.hash.slice(1)));
function markSection() {
  let current = -1;
  sections.forEach((section, index) => { if (section.getBoundingClientRect().top < innerHeight * 0.4) current = index; });
  links.forEach((link, index) => (index === current ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current')));
}
addEventListener('scroll', markSection, { passive: true });
markSection();

/* ---- Conversations ---- */
const stage = $('#stage');
const scrub = $('#scrub');
const flash = $('#flash');
const ceiling = $('#ceiling');
const playButton = $('#play');
const speedButton = $('#speed');
const [playIcon, pauseIcon, replayIcon, boltIcon] = $('#play-icons').children;
const rows = $$('.row');
const panels = new Map($$('.panel').map((panel) => [panel.id, panel]));
let panel = null;
let chat = null;
let turns = [];
let steps = [];
let shown = 0;
let playing = 0;
let runs = 0;
let speed = 1;

const waits = new Set();
const wait = (ms) => new Promise((resolve) => {
  const timer = setTimeout(() => { waits.delete(entry); resolve(); }, ms / speed);
  const entry = { timer, resolve };
  waits.add(entry);
});
function stop() {
  playing = 0;
  for (const { timer, resolve } of waits) { clearTimeout(timer); resolve(); }
  waits.clear();
}

/* Puts the stage in the exact state after the first count steps. */
function settle(count, animated) {
  shown = clamp(count, 0, steps.length);
  steps.forEach((step, index) => {
    step.classList.toggle('pending', index >= shown);
    step.classList.remove('typing', 'running');
  });
  let best = 100;
  let forgetful = -1;
  let ended = null;
  steps.slice(0, shown).forEach((step) => {
    const { kind } = step.dataset;
    if (kind === 'finding') best = Number(step.dataset.ceiling);
    if (kind === 'forget') forgetful = turns.indexOf(step.parentElement);
    if (kind === 'end') ended = step.dataset.score;
  });
  turns.forEach((turn, index) => {
    const own = $$('.step', turn);
    const visible = own.filter((step) => !step.classList.contains('pending')).length;
    const judged = visible === own.length || own.slice(0, visible).some((step) => step.dataset.kind === 'finding');
    turn.classList.toggle('pending', visible === 0);
    turn.classList.toggle('forgotten', index < forgetful);
    // The agent looks fine until its mistake is on the record.
    const reply = $('.agent use', turn);
    reply.setAttribute('href', judged ? reply.dataset.own : '#face-bot-good');
    const segment = scrub.children[index];
    segment.style.setProperty('--f', visible / own.length);
    segment.className = judged ? turn.dataset.severity : '';
  });
  $('#ceiling-label').textContent = ended === null ? 'Best score still possible' : ended === '' ? 'Not scored' : 'Final score';
  if (ended === '') { rolling.delete(ceiling); ceiling.textContent = '–'; }
  else {
    const value = ended === null ? best : Number(ended);
    if (animated) roll(ceiling, value); else { rolling.delete(ceiling); ceiling.textContent = value; }
    ceiling.classList.toggle('low-score', value < 70);
  }
  setPlayButton();
}

function setPlayButton() {
  const [icon, label] = playing ? [pauseIcon, 'Pause'] : shown >= steps.length ? [replayIcon, 'Replay'] : [playIcon, 'Play'];
  playButton.replaceChildren(icon.cloneNode(true), Object.assign(document.createElement('span'), { textContent: label }));
  $('#step-back').disabled = shown === 0;
  $('#step-next').disabled = shown >= steps.length;
}

function follow(step) {
  const gap = step.getBoundingClientRect().bottom - chat.getBoundingClientRect().bottom + 28;
  if (gap > 0) chat.scrollBy({ top: gap, behavior: still ? 'auto' : 'smooth' });
}

const readingTime = (text) => clamp(500 + text.length * 17, 900, 3000);

/* Shows one step the way it happened. Resolves early when the replay is stopped. */
async function perform(step) {
  const { kind, status, severity } = step.dataset;
  const pop = (origin) => move(step, [{ transform: 'translateY(14px) scale(.96)', opacity: 0, transformOrigin: origin }, { transform: 'none', opacity: 1, transformOrigin: origin }], { duration: 320 });
  follow(step);
  if (kind === 'user') {
    pop('100% 100%');
    await wait(readingTime(step.textContent));
  } else if (kind === 'forget') {
    move(step, [{ clipPath: 'inset(0 50%)' }, { clipPath: 'inset(0 0)' }], { duration: 700 });
    boom(0.32);
    await wait(1900);
  } else if (kind === 'fault') {
    move(step, [{ transform: 'translateX(-22px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: STAMP });
    boom(0.4);
    await wait(1000);
  } else if (kind === 'tool') {
    step.classList.add('running');
    pop('0 50%');
    await wait(status === 'timeout' ? 1900 : 800);
    step.classList.remove('running');
    follow(step);
    if (status === 'timeout' || status === 'malformed') move(step, [0, -7, 6, -4, 2, 0].map((x) => ({ transform: 'translateX(' + x + 'px)' })), { duration: 340, easing: 'linear' });
    move($('.ring', step), [{ transform: 'scale(.3)' }, { transform: 'none' }], { duration: 300, easing: STAMP });
    await wait(status === 'ok' ? 650 : 1200);
  } else if (kind === 'agent') {
    step.classList.add('typing');
    pop('0 100%');
    await wait(950);
    step.classList.remove('typing');
    follow(step);
    move($('.words', step), [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
    await wait(readingTime(step.textContent));
  } else if (kind === 'finding') {
    move(step, [{ transform: 'translateY(10px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260 });
    move($('.tag', step), [{ transform: 'scale(3.4) rotate(-32deg)', opacity: 0 }, { transform: 'scale(1) rotate(-32deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: 'cubic-bezier(.6,0,.9,.6)' });
    if (severity === 'critical' || severity === 'high') {
      const size = severity === 'critical' ? 7 : 3;
      move(chat, [0, -size, size, -size / 2, 0].map((y) => ({ transform: 'translateY(' + y + 'px)' })), { duration: 300, delay: 260, easing: 'linear' });
      move(ceiling, [{ transform: 'none' }, { transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 480, delay: 220 });
    }
    await wait(readingTime(step.textContent));
  } else {
    move($('.display', step), [{ transform: 'scale(1.8)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: STAMP });
    move($('.end-face', step), [{ transform: 'translateY(26px)' }, { transform: 'none' }], { duration: 480, easing: STAMP });
    await wait(300);
  }
}

function boom(strength) {
  move(flash, [{ opacity: 0 }, { opacity: strength, offset: 0.12 }, { opacity: 0.04, offset: 0.3 }, { opacity: strength * 0.6, offset: 0.4 }, { opacity: 0 }], { duration: 560, easing: 'linear' });
}

async function play() {
  if (shown >= steps.length) { settle(0); chat.scrollTo(0, 0); }
  stop();
  const run = ++runs;
  playing = run;
  while (playing === run && shown < steps.length) {
    settle(shown + 1, true);
    await perform(steps[shown - 1]);
  }
  if (playing === run) { playing = 0; setPlayButton(); }
}
function pause() { stop(); settle(shown); }
function toggle() { if (playing) pause(); else play(); }
function stepBy(amount) {
  stop();
  settle(shown + amount, true);
  if (shown > 0) {
    follow(steps[shown - 1]);
    if (amount > 0) perform(steps[shown - 1]).then(() => {});
  }
}

const firstStepOf = (turn) => steps.findIndex((step) => step.parentElement === turn);
const stepsThrough = (turn) => firstStepOf(turn) + $$('.step', turn).length;

function buildScrub() {
  scrub.replaceChildren(...turns.map((turn) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.tip = turn.dataset.label;
    button.setAttribute('aria-label', turn.dataset.label);
    if (turn.dataset.fault) button.append(boltIcon.cloneNode(true));
    button.addEventListener('click', () => {
      const resume = playing !== 0;
      stop();
      settle(resume ? firstStepOf(turn) : stepsThrough(turn));
      if (resume) play(); else reveal(turn);
    });
    return button;
  }));
}

function reveal(element) {
  const top = element.getBoundingClientRect().top - chat.getBoundingClientRect().top;
  chat.scrollBy({ top: top - 8, behavior: still ? 'auto' : 'smooth' });
}

function select(id) {
  const next = panels.get(id);
  if (!next || next === panel) return;
  stop();
  const from = panel;
  if (from) { settle(steps.length); from.classList.remove('active'); }
  panel = next;
  chat = $('.chat', panel);
  turns = $$('.turn', panel);
  steps = $$('.step', panel);
  turns.forEach((turn) => { const use = $('.agent use', turn); use.dataset.own ??= use.getAttribute('href'); });
  panel.classList.add('active');
  buildScrub();
  settle(steps.length);
  rows.forEach((row) => (row.hash === '#' + id ? row.setAttribute('aria-current', 'true') : row.removeAttribute('aria-current')));
  chat.scrollTop = 0;
  if (from) move(panel, [{ transform: 'translateX(26px)', opacity: 0.2 }, { transform: 'none', opacity: 1 }], { duration: 320 });
}

let opener = null;
function openSheet() {
  if (!narrow.matches || stage.classList.contains('open')) return;
  opener = document.activeElement;
  stage.classList.add('open');
  document.body.classList.add('locked');
  $('#close-stage').focus({ preventScroll: true });
}
function closeSheet() {
  if (!stage.classList.contains('open')) return;
  pause();
  stage.classList.remove('open');
  document.body.classList.remove('locked');
  opener?.focus({ preventScroll: true });
}
$('#close-stage').addEventListener('click', closeSheet);
narrow.addEventListener('change', closeSheet);

/* Opens "S03" or "S03-t2", and plays from that turn when asked to. */
function go(hash, { watch = false, scroll = true } = {}) {
  const [id, turnId] = [hash.replace(/-t\d+$/, ''), hash];
  if (!panels.has(id)) return false;
  select(id);
  history.replaceState(null, '', '#' + hash);
  $$('.band').forEach((band) => band.classList.toggle('active', band.hash === '#' + id));
  openSheet();
  if (scroll && !narrow.matches) $('.explorer').scrollIntoView({ block: 'start', behavior: still ? 'auto' : 'smooth' });
  const turn = turns.find((item) => item.id === turnId);
  if (watch) {
    stop();
    settle(turn ? firstStepOf(turn) : 0);
    chat.scrollTo(0, turn ? chat.scrollHeight : 0);
    const run = ++runs;
    setTimeout(() => { if (runs === run) play(); }, still ? 0 : 650);
  } else if (turn) reveal(turn);
  return true;
}
document.addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey) return;
  const link = event.target.closest('a[href^="#"]');
  if (!link) return;
  const inList = link.classList.contains('row');
  if (go(link.hash.slice(1), { watch: 'watch' in link.dataset, scroll: !inList })) event.preventDefault();
});
addEventListener('hashchange', () => go(location.hash.slice(1)));

playButton.addEventListener('click', toggle);
$('#step-back').addEventListener('click', () => stepBy(-1));
$('#step-next').addEventListener('click', () => stepBy(1));
speedButton.addEventListener('click', () => {
  speed = speed === 1 ? 2 : speed === 2 ? 4 : 1;
  speedButton.textContent = speed + '×';
});

$('.explorer').addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  const { key, target } = event;
  if (key === 'Escape') closeSheet();
  else if (key === ' ' && !target.closest('button, summary')) toggle();
  else if (key === 'ArrowRight') stepBy(1);
  else if (key === 'ArrowLeft') stepBy(-1);
  else if ((key === 'ArrowDown' || key === 'ArrowUp') && target.closest('.row')) {
    const open = rows.filter((row) => !row.hidden);
    const next = open[open.indexOf(target.closest('.row')) + (key === 'ArrowDown' ? 1 : -1)];
    if (next) { next.focus(); if (!narrow.matches) go(next.hash.slice(1), { scroll: false }); }
  } else return;
  event.preventDefault();
});

/* ---- Filters: what stays slides to its new place ---- */
const filters = $$('[data-filter]');
const search = $('#search');
const said = new Map();
const saidIn = (id) => {
  if (!said.has(id)) said.set(id, panels.get(id).textContent.toLowerCase());
  return said.get(id);
};
function applyFilters() {
  const status = $('#status [aria-pressed="true"]').dataset.value;
  const query = search.value.trim().toLowerCase();
  const near = (box) => box.bottom > -200 && box.top < innerHeight + 200;
  const before = new Map();
  rows.forEach((row) => { if (!row.hidden) { const box = row.getBoundingClientRect(); if (near(box)) before.set(row, box.top); } });
  const keep = rows.filter((row) =>
    (!status || row.dataset.status === status) &&
    filters.every(({ value, dataset }) => !value || row.dataset[dataset.filter].split(' ').includes(value)) &&
    (!query || saidIn(row.hash.slice(1)).includes(query)));
  const kept = new Set(keep);
  rows.forEach((row) => { row.hidden = !kept.has(row); });
  $('#no-match').hidden = keep.length > 0;
  const after = keep.map((row) => [row, row.getBoundingClientRect()]).filter(([, box]) => near(box));
  for (const [row, box] of after) {
    const old = before.get(row);
    if (old === box.top) continue;
    move(row, old === void 0 ? [{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }] : [{ transform: 'translateY(' + (old - box.top) + 'px)' }, { transform: 'none' }], { duration: 340 });
  }
  if (panel && keep.length > 0 && !keep.some((row) => row.hash === '#' + panel.id)) select(keep[0].hash.slice(1));
}
$$('#status button').forEach((button) => button.addEventListener('click', () => {
  $$('#status button').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
  applyFilters();
}));
filters.forEach((filter) => filter.addEventListener('change', applyFilters));
let typing = 0;
search.addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(applyFilters, 140); });

/* ---- Prompt ---- */
const source = $('#diff-source');
if (source) {
  const body = $('.prompt-body');
  $$('#prompt-view button').forEach((button) => button.addEventListener('click', () => {
    $$('#prompt-view button').forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    body.dataset.view = button.dataset.value;
  }));
  const copy = $('#copy-prompt');
  const label = copy.textContent;
  let reset = 0;
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(source.dataset.patched);
      copy.textContent = 'Copied';
    } catch {
      copy.textContent = 'Copy blocked by the browser';
    }
    clearTimeout(reset);
    reset = setTimeout(() => { copy.textContent = label; }, 2000);
  });
  $('#download-diff').addEventListener('click', () => {
    const url = URL.createObjectURL(new Blob([source.content.textContent], { type: 'text/x-patch' }));
    Object.assign(document.createElement('a'), { href: url, download: 'system-prompt.patch' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

/* ---- Start ---- */
const linked = location.hash.slice(1);
stage.hidden = rows.length === 0;
if (rows.length > 0) select((rows.find((row) => row.dataset.status === 'failed') ?? rows[0]).hash.slice(1));
if (!linked || !go(linked)) {
  if (scrollY < 200) drawRun();
}
}`;
