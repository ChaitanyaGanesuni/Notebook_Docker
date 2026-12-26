import { calm, CHECK, count, EASE, gist, h, icon, method, seconds, shortName, sleep } from "./dom.js";
import { Mosaic } from "./mosaic.js";

const STRIP = 60;
const now = () => performance.now();

/** The build, drawn from its event stream. The same code runs live, on replay, and for the finished picture. */
export function createStage({ onTool, onTools, onAsk }) {
  const title = h("h1", {}, "Reading the API");
  const status = h("p");
  const notes = h("details", { className: "notes", hidden: true });
  const figure = h("b", {}, "");
  const unit = h("span", {}, "");
  const tally = h("div", { className: "tally", hidden: true }, figure, unit);
  const canvas = h("canvas", { role: "img" });
  const field = h("div", { className: "field" }, canvas);
  const grid = h("div", { className: "cards", hidden: true });
  const rail = h("div", { className: "rail" });
  const tip = h("div", { className: "tip", hidden: true });
  const root = h("section", { className: "stage", "aria-label": "Build" }, h("div", { className: "headline" }, h("div", {}, title, status, notes), tally), field, grid, rail, tip);

  let mosaic, cards, steps, tools, requests, warnings, pending, total, ticker, clock, current, source, live;
  let session = 0; // bumped on reset, so anything still animating from the last run stops touching the page

  function reset() {
    session++;
    clearInterval(ticker);
    clearInterval(clock);
    [mosaic, cards, steps, tools, requests, warnings, pending, total, current] = [undefined, new Map(), new Map(), [], [], [], [], 0, undefined];
    root.classList.remove("sorted");
    root.querySelectorAll(".saying").forEach((node) => node.remove());
    title.textContent = "Reading the API";
    status.textContent = "";
    notes.hidden = tally.hidden = grid.hidden = true;
    canvas.width = canvas.height = 0;
    field.classList.remove("flying");
    field.style.height = "";
    grid.replaceChildren();
    rail.replaceChildren();
  }

  const fieldHeight = () => (matchMedia("(max-width: 820px)").matches ? Math.max(220, innerHeight * 0.42) : Math.max(160, root.clientHeight - root.firstElementChild.offsetHeight - rail.offsetHeight));

  function fit() {
    if (!mosaic || !root.isConnected) return;
    const sorted = root.classList.contains("sorted");
    // Once settled only the width matters, and the heading shrinking mid-flight mustn't disturb the tiles.
    if (sorted && mosaic.width === root.clientWidth) return;
    const height = fieldHeight();
    field.style.height = `${sorted ? STRIP : height}px`;
    mosaic.resize(root.clientWidth, Math.max(height, STRIP), STRIP);
  }
  const watcher = new ResizeObserver(fit);
  watcher.observe(root);
  watcher.observe(root.firstElementChild);

  function roll(to, ms) {
    const run = session;
    const from = Number(figure.dataset.value ?? 0);
    figure.dataset.value = to;
    if (!ms || calm.matches) return void (figure.textContent = to.toLocaleString());
    const started = now();
    const frame = () => {
      if (run !== session) return;
      const progress = Math.min(1, (now() - started) / ms);
      figure.textContent = Math.round(from + (to - from) * (1 - (1 - progress) ** 4)).toLocaleString();
      if (progress < 1) requestAnimationFrame(frame);
    };
    frame();
  }

  function makeCard({ name, spec, endpoint }) {
    const [verb, path] = [mosaic.tiles[endpoint].method, mosaic.tiles[endpoint].path];
    const card = h("button", {
      type: "button",
      className: `card ${method(verb)}`,
      title: `${name}\n${verb} ${path}`,
      onclick: () => onTool(name),
      onmouseenter: () => mosaic?.highlight(endpoint),
      onmouseleave: () => mosaic?.highlight(-1),
    }, h("span", { className: "name" }, shortName(name, tools)), h("span", { className: "text" }, gist(spec)), h("span", { className: "pips" }), icon(CHECK));
    card.lastChild.classList.add("tick");
    cards.set(name, card);
    return card;
  }

  function write(name, text, instant) {
    const card = cards.get(name);
    if (!card) return;
    const target = card.querySelector(".text");
    target.textContent = gist(text);
    card.classList.remove("writing");
    card.classList.add("written");
    if (!instant && !calm.matches) target.animate([{ "--wipe": "0%" }, { "--wipe": "130%" }], { duration: 900, easing: "linear" });
  }

  function endStep(step, detail, t) {
    step.node.classList.remove("on");
    step.node.classList.add("over");
    step.ms = t - step.t;
    step.time.textContent = seconds(step.ms);
    if (detail) step.small.textContent = step.small.title = detail;
  }

  const say = (text) => h("div", { className: "saying" }, `“${text}”`);
  const centre = (node) => {
    const [box, outer] = [field.getBoundingClientRect(), root.getBoundingClientRect()];
    return { x: box.left - outer.left + (box.width - node.offsetWidth) / 2, y: box.top - outer.top + (STRIP - node.offsetHeight) / 2 };
  };

  /** Show the requests one at a time while Claude works through them. */
  function startTicker() {
    if (calm.matches || !requests.length) return;
    let index = 0;
    const next = () => {
      root.querySelector(".saying.idle")?.remove();
      const node = say(requests[index++ % requests.length].request);
      node.classList.add("idle");
      root.append(node);
      const { x, y } = centre(node);
      node.style.translate = `${x}px ${y}px`;
      node.animate([{ opacity: 0, transform: "translateY(14px)" }, { opacity: 1, transform: "none" }], { duration: 260, easing: EASE });
    };
    next();
    ticker = setInterval(next, 1150);
  }

  /** Tests finish faster than anyone can see, so fill the marks over about a second. */
  function drainTests() {
    const run = session;
    const frame = () => {
      if (run !== session || !pending.length) return;
      for (const { name, ok } of pending.splice(0, Math.max(1, Math.ceil(total / 55)))) {
        const mark = cards.get(name.split(" ")[0])?.querySelector(".pips i:not(.ok, .bad)");
        mark?.classList.add(ok ? "ok" : "bad");
      }
      requestAnimationFrame(frame);
    };
    frame();
  }

  const handlers = {
    start(event) {
      source = event.source;
      const file = source.split(/[\\/]/).pop();
      title.textContent = /^https?:/.test(source) ? new URL(source).host : file;
      status.textContent = `Reading ${source}`;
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
        status.textContent = "Claude is choosing the endpoints an agent would need";
        if (!instant) mosaic?.scan(true);
      } else if (event.label === "Write descriptions") {
        status.textContent = "Claude is rewriting each description so an agent knows when to use the tool";
        if (!instant) cards.forEach((card) => card.classList.add("writing"));
      } else if (event.label === "Check routing") {
        status.textContent = "Does Claude pick the right tool for a real request?";
        if (!instant) startTicker();
      } else if (event.label === "Generate and test") status.textContent = "Writing the server and testing every tool against a mock of the API";
    },

    detail(event) {
      if (current) current.small.textContent = event.text;
    },

    "step-done"(event) {
      if (current) endStep(current, event.detail, event.t);
      mosaic?.scan(false);
      cards.forEach((card) => card.classList.remove("writing"));
    },

    warn(event) {
      warnings.push(event.message);
      notes.hidden = false;
      notes.replaceChildren(h("summary", {}, count(warnings.length, "note")), h("ul", {}, warnings.map((text) => h("li", {}, text))));
    },

    async read(event, instant) {
      title.textContent = event.title;
      status.textContent = event.kind;
      tally.hidden = false;
      const n = event.endpoints.length;
      unit.textContent = n === 1 ? "endpoint" : "endpoints";
      figure.dataset.value = 0;
      canvas.setAttribute("aria-label", `${count(n, "endpoint")}, one tile each, coloured by HTTP method`);
      mosaic = new Mosaic(canvas, event.endpoints);
      fit();
      mosaic.appear(instant);
      roll(n, instant ? 0 : 1100);
      if (!instant && !calm.matches) await sleep(1500);
    },

    async chosen(event, instant) {
      const run = session;
      ({ tools } = event);
      const still = instant || calm.matches;
      const nodes = tools.map(makeCard);
      mosaic.scan(false);
      mosaic.sort(tools.map((tool) => tool.endpoint), still);
      unit.textContent = tools.length === 1 ? "tool" : "tools";
      status.textContent = tools.length < mosaic.tiles.length ? `${tools.length} of them become tools` : "Every endpoint becomes a tool";
      roll(tools.length, still ? 0 : 1200);
      if (!still) await sleep(1250);
      if (run !== session) return;

      const outer = root.getBoundingClientRect();
      const top = field.getBoundingClientRect().top - outer.top;
      const from = still ? [] : tools.map((tool) => mosaic.rect(tool.endpoint));
      grid.hidden = false;
      grid.replaceChildren(...nodes);
      field.style.height = `${STRIP}px`;
      root.classList.add("sorted");
      mosaic.settle(still);
      if (still) return;

      field.classList.add("flying");
      grid.classList.add("flying");
      const flights = nodes.slice(0, 80).map((node, index) => {
        const box = node.getBoundingClientRect();
        const { x, y, w, h: height } = from[index];
        const delay = index * Math.min(22, 700 / nodes.length);
        const options = { duration: 720, delay, easing: "cubic-bezier(.5, 0, .1, 1)", fill: "backwards" };
        node.style.transformOrigin = "0 0";
        node.animate([{ width: "100%" }, { width: "100%", offset: 0.62 }, { width: "6px" }], { ...options, duration: 1050, pseudoElement: "::before" });
        return node.animate(
          [{ transform: `translate(${x + outer.left - box.left}px, ${y + top + outer.top - box.top}px) scale(${w / box.width}, ${height / box.height})` }, { transform: "none" }],
          options,
        ).finished;
      });
      await Promise.allSettled(flights);
      if (run !== session) return;
      field.classList.remove("flying");
      grid.classList.remove("flying");
      await sleep(350);
    },

    described(event, instant) {
      event.tools.forEach((tool, index) => (instant ? write(tool.name, tool.description, true) : setTimeout(write, index * 110, tool.name, tool.description)));
    },

    requests(event) {
      ({ requests } = event);
      if (current?.label === "Check routing" && current.ms === undefined && !ticker) startTicker();
    },

    async routed(event, instant) {
      clearInterval(ticker);
      ticker = undefined;
      root.querySelector(".saying.idle")?.remove();
      const missed = new Map(event.misses.map((miss) => [miss.request, miss]));
      const land = ({ tool, request }) => {
        const card = cards.get(tool);
        if (!card) return;
        const miss = missed.get(request);
        card.classList.add(miss ? "missed" : "routed");
        card.title += miss ? `\nMissed: “${request}” went to ${miss.chose}` : `\nPicked for: “${request}”`;
      };
      if (instant || calm.matches) return requests.forEach(land);
      const run = session;
      const gap = Math.min(85, 2600 / requests.length);
      await Promise.all(requests.map(async (item, index) => {
        await sleep(index * gap);
        const card = cards.get(item.tool);
        if (run !== session || !card) return;
        const node = say(item.request);
        root.append(node);
        const start = centre(node);
        const [box, outer] = [card.getBoundingClientRect(), root.getBoundingClientRect()];
        const end = { x: box.left - outer.left + box.width / 2 - node.offsetWidth / 2, y: box.top - outer.top + box.height / 2 - node.offsetHeight / 2 };
        await node.animate(
          [
            { transform: `translate(${start.x}px, ${start.y}px) scale(.9)`, opacity: 0 },
            { transform: `translate(${start.x}px, ${start.y}px)`, opacity: 1, offset: 0.2 },
            { transform: `translate(${end.x}px, ${end.y}px) scale(.35)`, opacity: 0.9 },
          ],
          { duration: 760, easing: "cubic-bezier(.5, 0, .2, 1)" },
        ).finished.catch(() => {});
        node.remove();
        if (run !== session) return;
        land(item);
        card.animate([{ scale: 1.05 }, { scale: 1 }], { duration: 320, easing: EASE });
      }));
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
      status.textContent = `${count(event.tests, "test")} passed. Built in ${seconds(event.t)}${event.costUsd ? ` with $${event.costUsd.toFixed(2)} of Claude usage at API prices` : ""}.`;
      for (const step of steps.values()) if (step.ms !== undefined) step.node.style.flexGrow = 1 + (4 * step.ms) / event.t;
      if (instant || calm.matches) return;
      [...cards.values()].slice(0, 80).forEach((card, index) => card.animate([{ translate: "0 0" }, { translate: "0 -7px" }, { translate: "0 0" }], { duration: 420, delay: index * 14, easing: "ease-in-out" }));
      await sleep(500);
    },

    failed(event) {
      clearInterval(clock);
      clearInterval(ticker);
      mosaic?.scan(false);
      root.querySelector(".saying.idle")?.remove();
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
    fresh: () => finish(h("button", { type: "button", className: "quiet", onclick: onAsk }, "Ask Claude"), h("button", { type: "button", className: "solid", onclick: onTools }, "Try the tools")),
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
    const stop = () => finish(h("p", {}, "Waits shortened"), h("button", { type: "button", className: "quiet", onclick: () => show(events) }, "Skip to the end"));
    for (const event of events) {
      const wait = Math.min(1600, (event.t - before) / 3);
      before = event.t;
      if (wait > 30 && !calm.matches) await sleep(wait);
      if (run !== session) return;
      await push(event);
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
