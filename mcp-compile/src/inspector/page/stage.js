import { calm, CHECK, count, counter, courier, EASE, flood, gist, h, icon, method, rise, seconds, SETTLE, shortName, sleep } from "./dom.js";
import { Mosaic } from "./mosaic.js";

const STRIP = 58;
const GAP = 8;
/** Replaying shortens the waits. Writing takes longest and says the least per second; decisions are already quick. */
const PACE = { picked: 1.7, writing: 3.2, described: 3.2, decided: 0.9 };
const now = () => performance.now();
const narrow = matchMedia("(max-width: 820px)");

/** The build, drawn from its event stream. The same code runs live, on replay, and for the finished picture. */
export function createStage({ onTool, onTools, onAsk }) {
  const title = h("h1", {}, "Reading the API");
  const status = h("p");
  const notes = h("details", { className: "notes", hidden: true });
  const figure = counter();
  const unit = h("span");
  const tally = h("div", { className: "tally", hidden: true }, figure, unit);
  const headline = h("div", { className: "headline" }, h("div", {}, title, status, notes), tally);
  const canvas = h("canvas", { role: "img" });
  const field = h("div", { className: "field" }, canvas);
  const grid = h("div", { className: "cards", hidden: true });
  const rail = h("div", { className: "rail" });
  const tip = h("div", { className: "tip", hidden: true });
  const request = h("p", { className: "request-big" });
  const went = h("p", { className: "went" });
  const score = counter();
  const outOf = h("span");
  const band = h("div", { className: "band", hidden: true, "aria-hidden": "true" }, h("div", {}, request, went), h("div", { className: "score" }, score, outOf));
  const root = h("section", { className: "stage", "aria-label": "Build" }, headline, field, grid, rail, band, tip);

  let mosaic, cards, typists, steps, tools, requests, decided, warnings, pending, total, clock, current, live, picks, right, routing, typing;
  let session = 0; // bumped on reset, so anything still animating from the last run stops touching the page

  function reset() {
    session++;
    clearInterval(clock);
    [mosaic, cards, typists, steps, tools, requests, decided, warnings, pending] = [undefined, new Map(), new Map(), new Map(), [], [], new Map(), [], []];
    [total, current, picks, right, routing, typing] = [0, undefined, 0, 0, undefined, false];
    root.classList.remove("sorted");
    root.querySelectorAll(".courier").forEach((node) => node.remove());
    title.textContent = "Reading the API";
    status.textContent = "";
    notes.hidden = tally.hidden = grid.hidden = band.hidden = true;
    canvas.width = canvas.height = 0;
    field.classList.remove("flying");
    field.style.height = "";
    figure.set("0", true);
    grid.replaceChildren();
    rail.replaceChildren();
  }

  const speak = (text, instant) => {
    if (status.textContent === text) return;
    status.textContent = text;
    if (!instant && !calm.matches) status.animate([{ opacity: 0, translate: "0 12px" }, { opacity: 1, translate: "0 0" }], { duration: 460, easing: EASE });
  };

  const fieldHeight = () => (narrow.matches ? Math.max(260, innerHeight * 0.5) : Math.max(160, root.clientHeight - headline.offsetHeight - rail.offsetHeight));

  function fit() {
    if (!mosaic || !root.isConnected) return;
    const sorted = root.classList.contains("sorted");
    arrange();
    // Once settled only the width matters.
    if (sorted && mosaic.width === root.clientWidth) return;
    const height = fieldHeight();
    field.style.height = `${sorted ? STRIP : height}px`;
    mosaic.resize(root.clientWidth, Math.max(height, STRIP), STRIP);
  }

  /** As few columns as still get every card on screen, and cards as tall as the room allows. */
  function arrange() {
    if (grid.hidden || !cards.size) return;
    const width = grid.clientWidth - (narrow.matches ? 32 : 56);
    const height = narrow.matches ? 0 : grid.clientHeight - 34;
    const most = Math.max(1, Math.floor((width + GAP) / (narrow.matches ? 330 : 212)));
    let columns = Math.min(most, Math.max(1, Math.ceil(width / 340)));
    while (columns < most && Math.ceil(cards.size / columns) * (96 + GAP) - GAP > height) columns++;
    const rows = Math.ceil(cards.size / columns);
    const tall = Math.floor(Math.min(200, Math.max(96, (height - (rows - 1) * GAP) / rows)));
    grid.style.gridTemplateColumns = `repeat(${columns}, minmax(0, 1fr))`;
    grid.style.gridAutoRows = `${tall}px`;
    grid.style.setProperty("--lines", Math.max(2, Math.floor((tall - 52) / 18.5)));
  }
  const watcher = new ResizeObserver(fit);
  watcher.observe(root);
  watcher.observe(headline);

  function makeCard({ name, spec, endpoint }) {
    const { method: verb, path } = mosaic.tiles[endpoint];
    const card = h("button", {
      type: "button",
      className: `card ${method(verb)}`,
      title: `${name}\n${verb} ${path}`,
      onclick: () => onTool(name),
      onmouseenter: () => mosaic?.highlight(endpoint),
      onmouseleave: () => mosaic?.highlight(-1),
    }, h("span", { className: "name" }, shortName(name, tools)), h("span", { className: "text" }, h("span", {}, gist(spec))), h("span", { className: "pips" }), icon(CHECK));
    card.lastChild.classList.add("tick");
    cards.set(name, card);
    return card;
  }

  /** Reveal text a little every frame, so bursts from Claude read as steady writing. */
  function type() {
    if (typing) return;
    typing = true;
    const run = session;
    const frame = () => {
      if (run !== session) return;
      const active = [...typists.values()];
      for (const typist of active) {
        const left = typist.full.length - typist.shown;
        if (left > 0) {
          typist.shown += Math.ceil(left / 9);
          typist.line.textContent = typist.full.slice(0, typist.shown);
          typist.moved = now();
        }
        // Claude has moved on to the arguments or the next tool.
        typist.card.classList.toggle("typing", now() - typist.moved < 650);
      }
      const lifts = active.map(({ line }) => Math.max(0, line.offsetHeight - line.parentNode.clientHeight));
      active.forEach(({ line, card }, index) => (line.style.translate = card.classList.contains("typing") ? `0 ${-lifts[index]}px` : "0 0"));
      if ((typing = typists.size > 0)) requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }

  /** The finished description. The card fills with its colour to say so. */
  function write(name, text, instant) {
    const card = cards.get(name);
    if (!card) return;
    typists.delete(name);
    const line = card.querySelector(".text > span");
    line.textContent = gist(text);
    line.style.translate = "";
    card.classList.remove("waiting", "typing");
    card.classList.add("written");
    if (!instant) flood(card, 760);
  }

  function endStep(step, detail, t) {
    step.node.classList.remove("on");
    step.node.classList.add("over");
    step.ms = t - step.t;
    step.time.textContent = seconds(step.ms);
    if (detail) step.small.textContent = step.small.title = detail;
  }

  const point = (node, across = 0.5) => {
    const [box, outer] = [node.getBoundingClientRect(), root.getBoundingClientRect()];
    return { x: box.left - outer.left + box.width * across, y: box.top - outer.top + box.height / 2 };
  };
  const onScreen = ({ tool }) => {
    const card = cards.get(tool);
    if (!card) return false;
    const [box, outer] = [card.getBoundingClientRect(), grid.getBoundingClientRect()];
    return box.top >= outer.top - 4 && box.bottom <= Math.min(outer.bottom, innerHeight) + 4;
  };

  function mark({ tool, request: text, chose }) {
    const card = cards.get(tool);
    if (!card) return;
    const ok = chose === tool;
    card.classList.add(ok ? "routed" : "missed");
    card.title += ok ? `\nPicked for: “${text}”` : `\nMissed: “${text}” went to ${chose}`;
  }

  /**
   * The routing check: one request at a time, big enough to read, landing on the tool Claude picked.
   * Decisions come several a second, so the ones in between just tick their card.
   */
  function startRouting() {
    if (routing || calm.matches || !requests.length) return;
    const run = session;
    // Claude gets the requests in this order, so it answers them in roughly this order too.
    const order = [...requests].sort((a, b) => a.request.localeCompare(b.request));
    routing = { shown: undefined, over: false };
    band.style.minHeight = `${Math.max(172, headline.offsetHeight + STRIP + 6)}px`;
    band.hidden = false;
    band.classList.remove("closing");
    score.set("0", true);
    outOf.textContent = `of ${requests.length} right`;
    band.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0)" }], { duration: 520, easing: "cubic-bezier(.6, 0, .1, 1)" });

    const started = now();
    const act = async () => {
      await sleep(260);
      while (run === session) {
        const open = order.filter((item) => !decided.has(item.request));
        if (!open.length || routing.over) return;
        // Pick one Claude will reach by the time it has been read.
        const gap = decided.size > 3 ? (now() - routing.first) / decided.size : 140;
        const ahead = open.slice(decided.size ? Math.ceil(650 / gap) : 0);
        const item = ahead.find(onScreen) ?? ahead[0] ?? open.at(-1);
        routing.shown = item.request;
        went.replaceChildren();
        request.classList.toggle("long", item.request.length > 90);
        rise(request, item.request, { step: Math.min(30, 420 / item.request.split(" ").length), ms: 460 });
        const since = now();
        while (run === session && !decided.has(item.request) && !routing.over) await sleep(30);
        await sleep(Math.max(0, 850 - (now() - since)));
        if (run !== session) return;
        const decision = decided.get(item.request);
        if (!decision) return;
        const card = cards.get(decision.chose);
        const colour = method(mosaic.tiles[tools.find(({ name }) => name === decision.chose)?.endpoint]?.method);
        const square = h("i", { className: colour });
        went.replaceChildren(square, shortName(decision.chose, tools));
        went.animate([{ opacity: 0, translate: "-14px 0" }, { opacity: 1, translate: "0 0" }], { duration: 260, easing: EASE });
        if (card) {
          await sleep(90);
          await courier(root, colour, point(square), point(card, 0.12), { ms: 480 });
          if (run !== session) return;
          card.animate([{ scale: 1.07 }, { scale: 1 }], { duration: 700, easing: SETTLE });
          flood(card, 620);
        }
        mark(decision);
        routing.shown = undefined;
        await sleep(240);
        if (run !== session) return;
        await request.animate([{ opacity: 1, translate: "0 0" }, { opacity: 0, translate: "0 -18px" }], { duration: 170, easing: "ease-in" }).finished.catch(() => {});
      }
    };
    routing.started = started;
    routing.act = act();
  }

  function decide(decision, instant) {
    if (routing && !decided.size) routing.first = now();
    decided.set(decision.request, decision);
    if (decision.chose === decision.tool) right++;
    score.set(right);
    if (routing?.shown === decision.request) return; // lands with its own animation
    mark(decision);
    const card = cards.get(decision.tool);
    if (!instant && card && !calm.matches) card.animate([{ scale: 1.045 }, { scale: 1 }], { duration: 520, easing: SETTLE });
  }

  /** Tests finish faster than anyone can see, so fill the marks over about a second. */
  function drainTests() {
    const run = session;
    const frame = () => {
      if (run !== session || !pending.length) return;
      for (const { name, ok } of pending.splice(0, Math.max(1, Math.ceil(total / 60)))) {
        const pip = cards.get(name.split(" ")[0])?.querySelector(".pips i:not(.ok, .bad)");
        pip?.classList.add(ok ? "ok" : "bad");
      }
      requestAnimationFrame(frame);
    };
    frame();
  }

  const handlers = {
    start(event, instant) {
      const { source } = event;
      const name = /^https?:/.test(source) ? new URL(source).host : source.split(/[\\/]/).pop();
      if (instant) title.textContent = name;
      else rise(title, name);
      speak(`Reading ${source}`, instant);
      for (const label of event.steps) {
        const time = h("span");
        const small = h("small", {}, "\u00a0");
        const node = h("div", { className: "step" }, h("b", {}, h("span", {}, label), time), small);
        steps.set(label, { node, time, small, label });
      }
      rail.replaceChildren(...[...steps.values()].map((step) => step.node));
      rail.lastChild?.classList.add("last");
    },

    step(event, instant) {
      for (const step of steps.values()) {
        if (step.label === event.label) break;
        if (step.t === undefined) step.node.classList.add("skipped");
      }
      current = steps.get(event.label);
      if (!current) return;
      const step = current;
      step.t = event.t;
      step.node.classList.add("on");
      clearInterval(clock);
      if (live && !instant) {
        const started = now();
        clock = setInterval(() => step.ms === undefined && (step.time.textContent = seconds(now() - started)), 100);
      }
      if (event.label === "Choose tools" && steps.has("Write descriptions")) {
        speak("Claude is reading every endpoint", instant);
        if (!instant) mosaic?.scan(true);
      } else if (event.label === "Write descriptions") {
        speak("Claude is rewriting each description so an agent knows when to use the tool", instant);
        if (!instant) cards.forEach((card) => card.classList.add("waiting"));
      } else if (event.label === "Check routing") {
        speak("Does Claude pick the right tool for a real request?", instant);
        if (!instant) startRouting();
      } else if (event.label === "Generate and test") speak("Writing the server and testing every tool against a mock of the API", instant);
    },

    detail(event) {
      if (current) current.small.textContent = event.text;
    },

    "step-done"(event) {
      if (current) endStep(current, event.detail, event.t);
      mosaic?.scan(false);
      cards.forEach((card) => card.classList.remove("waiting", "typing"));
      typists.clear();
    },

    warn(event) {
      warnings.push(event.message);
      notes.hidden = false;
      notes.replaceChildren(h("summary", {}, count(warnings.length, "note")), h("ul", {}, warnings.map((text) => h("li", {}, text))));
    },

    async read(event, instant) {
      if (instant) title.textContent = event.title;
      else rise(title, event.title, { delay: 120 });
      speak(event.kind, instant);
      tally.hidden = false;
      const n = event.endpoints.length;
      unit.textContent = n === 1 ? "endpoint" : "endpoints";
      canvas.setAttribute("aria-label", `${count(n, "endpoint")}, one tile each, grouped by area and coloured by HTTP method`);
      mosaic = new Mosaic(canvas, event.endpoints);
      fit();
      mosaic.appear(instant);
      figure.set(n, instant);
      if (!instant && !calm.matches) await sleep(2300);
    },

    picked(event, instant) {
      if (instant) return;
      mosaic.pick(event.endpoint);
      status.textContent = `Claude has picked ${++picks} so far`;
    },

    async chosen(event, instant) {
      const run = session;
      ({ tools } = event);
      const still = instant || calm.matches;
      const nodes = tools.map(makeCard);
      mosaic.scan(false);
      mosaic.sort(tools.map((tool) => tool.endpoint), still);
      unit.textContent = tools.length === 1 ? "tool" : "tools";
      speak(tools.length < mosaic.tiles.length ? `${tools.length} of them become tools` : "Every endpoint becomes a tool", instant);
      figure.set(tools.length, still);
      if (!still) await sleep(1150);
      if (run !== session) return;

      const outer = root.getBoundingClientRect();
      const top = field.getBoundingClientRect().top - outer.top;
      const from = still ? [] : tools.map((tool) => mosaic.rect(tool.endpoint));
      const heads = [title, figure].map((node) => [node, node.getBoundingClientRect(), parseFloat(getComputedStyle(node).fontSize)]);
      grid.hidden = false;
      grid.replaceChildren(...nodes);
      field.style.height = `${STRIP}px`;
      root.classList.add("sorted");
      arrange();
      mosaic.settle(still);
      if (still) return;

      // The layout has already changed; everything flies from where it was.
      for (const [node, box, size] of heads) {
        const to = node.getBoundingClientRect();
        node.style.transformOrigin = "0 0";
        node.animate([{ transform: `translate(${box.left - to.left}px, ${box.top - to.top}px) scale(${size / parseFloat(getComputedStyle(node).fontSize)})` }, { transform: "none" }], { duration: 760, easing: "cubic-bezier(.6, 0, .1, 1)" });
      }
      for (const node of [status, unit]) node.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 480, fill: "backwards" });
      field.classList.add("flying");
      grid.classList.add("flying");
      const flights = nodes.slice(0, 80).map((node, index) => {
        const box = node.getBoundingClientRect();
        const { x, y, w, h: height } = from[index];
        const delay = index * Math.min(26, 780 / nodes.length);
        const options = { duration: 780, delay, easing: "cubic-bezier(.55, 0, .1, 1)", fill: "backwards" };
        node.style.transformOrigin = "0 0";
        node.animate([{ clipPath: "inset(0)" }, { clipPath: "inset(0)", offset: 0.62 }, {}], { ...options, duration: 1150, pseudoElement: "::before" });
        for (const child of node.children) child.animate([{ opacity: 0 }, { opacity: 0, offset: 0.62 }, {}], { ...options, duration: 1250 });
        return node.animate(
          [{ transform: `translate(${x + outer.left - box.left}px, ${y + top + outer.top - box.top}px) scale(${w / box.width}, ${height / box.height})` }, { transform: "none" }],
          options,
        ).finished;
      });
      await Promise.allSettled(flights);
      if (run !== session) return;
      field.classList.remove("flying");
      grid.classList.remove("flying");
      await sleep(300);
    },

    writing(event, instant) {
      const card = cards.get(event.tool);
      if (instant || !card) return;
      const line = card.querySelector(".text > span");
      if (calm.matches) return;
      let typist = typists.get(event.tool);
      if (!typist || event.fresh) {
        typist = { card, line, full: "", shown: 0, moved: now() };
        line.textContent = "";
        typists.set(event.tool, typist);
        card.classList.remove("waiting");
      }
      typist.full += event.text;
      type();
    },

    described(event, instant) {
      const run = session;
      event.tools.forEach((tool, index) => (instant ? write(tool.name, tool.description, true) : setTimeout(() => run === session && write(tool.name, tool.description), index * 90)));
    },

    requests(event, instant) {
      ({ requests } = event);
      if (!instant && current?.label === "Check routing" && current.ms === undefined) startRouting();
    },

    decided: decide,

    async routed(event, instant) {
      const run = session;
      const missed = new Map(event.misses.map((miss) => [miss.request, miss.chose]));
      // Builds recorded before decisions were, or cut short: fill in the rest from the totals.
      for (const item of requests.filter((entry) => !decided.has(entry.request))) {
        if (!instant && !calm.matches) await sleep(110);
        if (run !== session) return;
        decide({ ...item, chose: missed.get(item.request) ?? item.tool }, instant);
      }
      if (!routing || instant) return;
      routing.over = true;
      await routing.act;
      if (run !== session) return;
      went.replaceChildren();
      request.classList.remove("long");
      rise(request, right === requests.length ? `Claude picked the right tool all ${right} times` : `Claude picked the right tool ${right} times out of ${requests.length}`, { ms: 520 });
      await sleep(1250);
      if (run !== session) return;
      await band.animate([{ clipPath: "inset(0)" }, { clipPath: "inset(0 0 100% 0)" }], { duration: 420, easing: "cubic-bezier(.7, 0, .3, 1)" }).finished.catch(() => {});
      if (run === session) band.hidden = true;
    },

    testing(event) {
      for (const [name, marks] of Object.entries(event.perTool)) {
        total += marks;
        cards.get(name)?.querySelector(".pips").replaceChildren(...Array.from({ length: marks }, () => h("i")));
      }
    },

    tested(event) {
      pending.push(event);
      if (pending.length === 1) drainTests();
    },

    async done(event, instant) {
      const run = session;
      if (instant) pending.splice(0).forEach(({ name, ok }) => cards.get(name.split(" ")[0])?.querySelector(".pips i:not(.ok, .bad)")?.classList.add(ok ? "ok" : "bad"));
      while (pending.length && run === session) await sleep(30);
      if (run !== session) return;
      clearInterval(clock);
      speak(`${count(event.tests, "test")} passed. Built in ${seconds(event.t)}${event.costUsd ? ` with $${event.costUsd.toFixed(2)} of Claude usage at API prices` : ""}.`, instant);
      for (const step of steps.values()) if (step.ms !== undefined) step.node.style.flexGrow = 1 + (4 * step.ms) / event.t;
      if (instant || calm.matches) return;
      // One wave of colour across the finished set, from the top left.
      const outer = grid.getBoundingClientRect();
      for (const card of [...cards.values()].slice(0, 80)) {
        const box = card.getBoundingClientRect();
        const delay = 120 + ((box.left - outer.left) + (box.top - outer.top) * 1.3) * 0.42;
        flood(card, 900, delay);
        card.animate([{ translate: "0 0" }, { translate: "0 -9px", offset: 0.35 }, { translate: "0 0" }], { duration: 760, delay, easing: "ease-in-out" });
      }
      await sleep(1100);
    },

    failed(event) {
      clearInterval(clock);
      mosaic?.scan(false);
      band.hidden = true;
      if (routing) routing.over = true;
      cards.forEach((card) => card.classList.remove("waiting", "typing"));
      typists.clear();
      current?.node.classList.remove("on");
      title.textContent = "The build stopped";
      status.textContent = event.message;
    },
  };

  field.addEventListener("pointermove", (event) => {
    if (!mosaic) return;
    const [box, outer] = [field.getBoundingClientRect(), root.getBoundingClientRect()];
    const index = mosaic.at(event.clientX - box.left, event.clientY - box.top);
    const tile = mosaic.tiles[index];
    mosaic.highlight(index);
    tip.hidden = !tile;
    if (!tile) return;
    tip.textContent = `${tile.method} ${tile.path}`;
    const left = Math.min(event.clientX - outer.left + 14, outer.width - tip.offsetWidth - 10);
    tip.style.translate = `${Math.max(10, left)}px ${event.clientY - outer.top + 18}px`;
  });
  field.addEventListener("pointerleave", () => ((tip.hidden = true), mosaic?.highlight(-1)));

  function finish(...children) {
    rail.querySelector(".finish")?.remove();
    rail.append(h("div", { className: "finish" }, ...children));
    fit();
  }
  const actions = {
    fresh: () => finish(h("button", { type: "button", className: "quiet", onclick: onTools }, "Try the tools"), h("button", { type: "button", className: "solid", onclick: onAsk }, "Ask Claude")),
    past: (events) => finish(h("button", { type: "button", className: "solid", onclick: () => replay(events) }, "Replay the build")),
  };

  let chain = Promise.resolve();
  /** Events queue behind the animation of the one before, so a fast build still plays in order. */
  function push(event, instant = false) {
    const run = session;
    chain = chain.then(() => (run === session ? handlers[event.type]?.(event, instant) : undefined)).catch((error) => console.error(error));
    return chain;
  }

  async function show(events) {
    reset();
    live = false;
    chain = Promise.resolve();
    for (const event of events) push(event, true);
    await chain;
    actions.past(events);
  }

  /** Same events, same order, with the long waits cut down. */
  async function replay(events) {
    reset();
    live = false;
    chain = Promise.resolve();
    const run = session;
    let before = 0;
    let due = now();
    const stop = () => finish(h("p", {}, "Waits shortened"), h("button", { type: "button", className: "quiet", onclick: () => show(events) }, "Skip to the end"));
    for (const event of events) {
      due += calm.matches ? 0 : Math.min(1100, (event.t - before) / (PACE[event.type] ?? 3));
      before = event.t;
      if (due - now() > 4) await sleep(due - now());
      if (run !== session) return;
      await push(event);
      // An animation that ran long pushes the rest back; it doesn't make them rush.
      due = Math.max(due, now() - 20);
      if (event.type === "start") stop();
    }
    if (run === session) actions.past(events);
  }

  reset();
  return {
    root,
    push,
    show,
    replay,
    goLive: () => ((live = true), reset()),
    ready: () => chain.then(actions.fresh),
    cards: () => cards,
    refit: fit,
  };
}
