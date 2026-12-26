import { arrive, calm, count, duration, gist, h, say, shortName, sleep } from "./dom.js";
import { createFactory } from "./factory.js";
import { learnColours, seg } from "./parts.js";
import { createStart } from "./start.js";

/** In a replay, how many times faster each kind of wait goes by. */
const PACE = { read: 1, picked: 3.4, writing: 3.4, described: 3.4, decided: 1.4 };
const n = (value) => Math.round(value).toLocaleString("en-US");
/** A link without the parts nobody reads, or a file's name. */
const brief = (source) => (/^https?:/.test(source) ? source.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "") : source.split(/[\\/]/).at(-1));

/** The build view: one factory, one line of words at a time, and the page's front door when nothing is being built. */
export function createBuild(world, actions) {
  const factory = createFactory(world);
  const title = h("h1", {});
  const under = h("p", { className: "under" });
  const slot = h("div", { className: "slot" });
  const words = h("div", { className: "words" }, title, under, slot);
  const spoken = h("p", { className: "unseen", role: "status" });

  const signName = h("b");
  const signText = h("p");
  const sign = h("div", { className: "sign pin" }, h("small", {}, ""), signName, signText);
  const badge = (className = "") => h("div", { className: `badge pin ${className}` });
  const [carried, letter, checks, tip] = [badge("path"), badge("letter"), badge("good"), badge()];
  const steps = h("ol", { className: "steps", "aria-hidden": "true" });
  const clock = h("span", { className: "clock" });
  const note = h("div", { className: "note" });
  const foot = h("div", { className: "foot" }, steps, clock, note);
  const scene = h("div", { className: "scene" }, h("div", { className: "pins", "aria-hidden": "true" }, sign, carried, letter, checks, tip), words, foot, spoken);
  const root = h("main", { className: "build" }, scene);

  const start = createStart({ onBuild: actions.build, onOpen: actions.open, eager: factory.eager });

  let b;
  let run = 0;
  /** Everything known about the build so far. */
  const blank = () => ({ events: [], tools: [], endpoints: [], text: new Map(), about: new Map(), requests: 0, misses: [], checks: 0, warnings: [], detail: "", began: performance.now() });
  let wordsFor;
  let hovered = -1;

  function reset() {
    run++;
    factory.reset();
    b = blank();
    wordsFor = undefined;
    hovered = -1;
    slot.replaceChildren();
    note.replaceChildren();
    for (const pin of [sign, carried, letter, checks, tip]) pin.style.visibility = "hidden";
  }

  /** One event from the compiler. */
  function feed(event) {
    const { on } = factory;
    b.events.push(event);
    if (event.type === "start") {
      Object.assign(b, { ai: event.ai, source: event.source, checking: event.steps.includes("Check routing") });
      steps.replaceChildren(...["Read", "Pick", "Label", ...(b.checking ? ["Try"] : []), "Test"].map((name) => h("li", {}, h("i"), h("span", {}, name))));
      on.feed();
    } else if (event.type === "detail") b.detail = event.text;
    else if (event.type === "warn") b.warnings.push(event.message);
    else if (event.type === "read") {
      Object.assign(b, { title: event.title, kind: event.kind, endpoints: event.endpoints });
      learnColours(event.endpoints.map(([, path]) => path));
      on.read(event.endpoints);
    } else if (event.type === "picked") on.pick(event.endpoint);
    else if (event.type === "chosen") {
      b.tools = event.tools;
      for (const tool of event.tools) b.about.set(tool.name, { title: tool.title, description: tool.spec });
      on.choose(event.tools);
      on.expectMail(Boolean(b.checking));
      if (!b.ai) event.tools.forEach((tool) => on.label(tool.name));
    } else if (event.type === "writing") {
      b.text.set(event.tool, (event.fresh ? "" : (b.text.get(event.tool) ?? "")) + event.text);
      // Six are written at once; follow one until it goes quiet.
      if (!b.follow || b.follow === event.tool || performance.now() - b.wroteAt > 900) (b.follow = event.tool), (b.wroteAt = performance.now());
      on.write();
    } else if (event.type === "described") {
      for (const tool of event.tools) b.about.set(tool.name, tool), b.text.delete(tool.name), on.label(tool.name), b.follow === tool.name && (b.follow = undefined);
      b.claude = true;
    } else if (event.type === "requests") b.requests = event.requests.length;
    else if (event.type === "decided") on.letter(event.tool, event.tool === event.chose, event.request);
    else if (event.type === "routed") (b.misses = event.misses), (b.routed = true), on.routed();
    else if (event.type === "testing") {
      b.perTool = event.perTool;
      b.checks = Object.values(event.perTool).reduce((sum, tests) => sum + tests, 0);
      // Whatever Claude left out keeps the docs' words, and still gets its box.
      b.tools.forEach((tool) => on.label(tool.name));
      on.routed();
      on.test();
    } else if (event.type === "done") Object.assign(b, { tests: event.tests, took: event.t }), on.finish();
    else if (event.type === "failed") (b.failed = event.message), on.fail();
    world.refresh();
  }

  /** The words for each phase. A function where they change while it lasts. */
  const s = () => factory.state;
  const SAYS = {
    reading: () => ["Reading the docs", b.detail || brief(b.source ?? "")],
    counting: () => [`${count(Math.max(1, s().landed), "thing")} it can do`, `Found in the ${b.title} (${b.kind})`],
    picking: () => (b.ai && !b.tools.length ? ["Claude picks the useful ones", s().picked ? `${n(s().picked)} so far, out of ${n(b.endpoints.length)}` : `Reading through all ${n(b.endpoints.length)}`] : [b.ai ? `Claude picks ${n(b.tools.length)}` : `Keeping ${b.tools.length === b.endpoints.length ? "all " : ""}${n(b.tools.length)}`, `${n(Math.min(s().picked, b.tools.length))} of ${n(b.tools.length)} on the belt`]),
    clearing: () => [`${n(b.tools.length)} make the cut`, `The other ${n(b.endpoints.length - b.tools.length)} aren't needed`],
    writing: () => [b.ai ? "Claude writes each label" : "Every tool gets a label", b.ai ? `So an assistant knows when to use it. ${n(s().boxes.length)} of ${n(b.tools.length)} done` : `${n(s().boxes.length)} of ${n(b.tools.length)} done, in the docs' own words`],
    trying: () => ["Does Claude pick the right one?", s().delivered ? `${n(s().delivered)}${b.requests ? ` of ${n(b.requests)}` : ""} realistic requests tried` : "Trying it with realistic requests"],
    packing: () => ["Packing it up", "Writing the server and installing it"],
    testing: () => ["Testing every tool", b.checks ? `${n(b.checks * s().sweep)} of ${n(b.checks)} checks passed` : "Against sample answers"],
    done: () => [`${count(b.tools.length, "tool")}, ready to go`, [`All ${n(b.tests)} tests passed.`, b.routed && s().sent && !b.misses.length && `Claude picked the right tool ${n(s().sent)} times out of ${n(s().sent)}.`, `Built in ${duration(b.took)}.`].filter(Boolean).join(" ")],
    failed: () => ["That didn't work", b.failed ?? ""],
    idle: () => ["Paste a link to any API", "The factory turns it into tools Claude can use."],
  };

  function finish() {
    const ready = actions.ready();
    slot.replaceChildren(h("div", { className: "buttons" },
      ready ? h("button", { type: "button", className: "cta", onclick: actions.ask }, "Ask Claude") : h("span", { className: "help" }, "Opening it"),
      ready && h("button", { type: "button", className: "plain", onclick: actions.tools }, "See the tools"),
      ready && h("button", { type: "button", className: "plain wide-only", onclick: actions.connect }, "Connect")));
    const lines = [...b.misses.map((miss) => `“${miss.request}” went to ${miss.chose} instead of ${miss.expected}.`), ...b.warnings];
    note.replaceChildren(lines.length ? h("details", {}, h("summary", {}, b.misses.length ? `${count(b.misses.length, "request")} went to another tool` : count(lines.length, "note")), h("ul", {}, lines.map((line) => h("li", {}, line)))) : "");
    b.finished = ready;
  }

  /** A new phase brings new words; within one, only the numbers move. */
  function speak(phase) {
    const [head, text] = SAYS[phase]();
    say(title, head);
    say(under, text);
    if (phase === "done" && b.finished !== actions.ready()) finish();
    if (phase === wordsFor) return;
    wordsFor = phase;
    root.dataset.phase = phase;
    arrive(title);
    arrive(under, { delay: 90, from: "translateY(18px)" });
    spoken.textContent = phase === "idle" ? "" : `${head}. ${text}`;
    if (phase === "idle") slot.replaceChildren(actions.canBuild() ? arrive(start.form, { delay: 170, from: "translateY(18px)" }) : "");
    else if (phase === "failed") {
      const [first, ...rest] = (b.failed ?? "").split("\n");
      say(under, first);
      slot.replaceChildren(rest.length ? h("pre", { className: "raw bad" }, rest.join("\n")) : "", h("div", { className: "buttons" }, actions.canBuild() ? h("button", { type: "button", className: "cta", onclick: () => begin(b.source) }, "Try another link") : h("p", { className: "help" }, "The terminal has the details.")));
    } else if (phase !== "done") slot.replaceChildren();
    if (phase === "done") arrive(slot, { delay: 180 });
  }

  const ORDER = ["reading", "counting", "picking", "clearing", "writing", "trying", "packing", "testing", "done"];
  function progress(phase) {
    foot.hidden = phase === "idle" || phase === "failed";
    if (foot.hidden) return;
    const st = s();
    const total = b.tools.length || 1;
    const done = [st.sprayed === undefined ? 0.15 : seg(st.now, st.sprayed, st.sprayed + st.spray + 0.8), b.tools.length ? st.picked / total : Math.min(0.9, st.picked / 30), st.boxes.length / total, ...(b.checking ? [st.routed && !st.mail.length ? 1 : (st.delivered ?? 0) / (b.requests || 60)] : []), st.sweep];
    const past = ORDER.indexOf(phase);
    [...steps.children].forEach((node, index) => {
      const value = phase === "done" ? 1 : Math.min(1, done[index]);
      node.style.setProperty("--done", value.toFixed(3));
      node.classList.toggle("full", value === 1);
      node.classList.toggle("now", value < 1 && (index === 0 || done[index - 1] >= 1) && past >= 0);
    });
    steps.hidden = phase === "done";
    clock.hidden = !b.live || phase === "done";
    say(clock, `${Math.round((b.took ?? performance.now() - b.began) / 1000)} s`);
  }

  function pins(phase) {
    const st = s();
    const wide = !world.narrow;
    const claw = st.job && !st.job.empty && st.job.load[0].taken ? st.job.load[0] : undefined;
    if (claw) say(carried, `${claw.verb} ${claw.path}`);
    b.claw = ease(b.claw, claw && phase === "picking" ? 1 : 0);
    world.pin(carried, ...factory.spots.claw(), b.claw);

    // What's being written now, else the label that was just finished.
    const latest = st.boxes.at(-1)?.tool.name;
    const live = b.follow && b.text.get(b.follow) && phase === "writing" && !st.toLabel.length ? b.follow : undefined;
    const name = live ?? (st.now - (b.signAt ?? -9) > 0.55 ? latest : b.signFor);
    if (name && name !== b.signFor) {
      b.signFor = name;
      b.signAt = st.now;
      say(sign.firstChild, shortName(name, b.tools));
      say(signName, b.about.get(name)?.title ?? name);
      if (!calm.matches) sign.lastChild.animate([{ opacity: 0.2 }, { opacity: 1 }], 200);
    }
    if (name) say(signText, live ? b.text.get(live) : gist(b.about.get(name)?.description ?? ""));
    sign.classList.toggle("typing", Boolean(live));
    if (live) signText.scrollTop = signText.scrollHeight;
    b.sign = ease(b.sign, name && phase === "writing" ? 1 : 0);
    if (wide) world.pin(sign, ...factory.spots.writer(), b.sign, 0, 0.62);
    else world.pin(sign, ...factory.spots.writer(), b.sign, 0.5, 1);

    const mail = st.flying.at(-1);
    if (mail && st.now - (b.mailAt ?? -9) > 0.85) (b.mailAt = st.now), say(letter, `“${mail.text}”`);
    b.letter = ease(b.letter, phase === "trying" && b.mailAt !== undefined ? 1 : 0);
    world.pin(letter, ...factory.spots.truck(), b.letter, 0.5, 1.2);

    say(checks, `${n(b.checks * st.sweep)} passed`);
    b.good = ease(b.good, phase === "testing" && st.sweep > 0 && b.checks ? 1 : 0);
    world.pin(checks, ...factory.spots.tester(), b.good);

    if (hovered >= 0 && phase === "done") {
      say(tip, st.boxes[hovered].tool.title);
      world.pin(tip, ...factory.spots.box(hovered), 1, 0.5, 1.25);
    } else world.pin(tip, 0, 0, 0, 0);
  }
  /** Labels grow and shrink instead of blinking on and off. */
  const ease = (now = 0, wanted) => (calm.matches || Math.abs(wanted - now) < 0.01 ? wanted : now + (wanted - now) * 0.22);

  factory.after = () => {
    const { phase } = s();
    speak(phase);
    progress(phase);
    pins(phase);
  };

  scene.addEventListener("pointermove", (event) => {
    const at = event.target.closest(".words, .foot") ? undefined : factory.toolAt(event);
    if ((at ?? -1) === hovered) return;
    hovered = at ?? -1;
    factory.on.hover(hovered);
    scene.style.cursor = hovered >= 0 ? "pointer" : "";
    world.refresh();
  });
  scene.addEventListener("click", (event) => {
    if (event.target.closest(".words, .foot")) return;
    const at = factory.toolAt(event);
    if (at !== undefined && actions.ready()) actions.openTool(s().boxes[at].tool.name);
  });

  function begin(source) {
    reset();
    foot.hidden = true;
    if (source) start.fill(source);
    void start.refresh();
    world.refresh(true);
    if (matchMedia("(pointer: fine)").matches) start.focus();
  }

  reset();
  return {
    root,
    show: () => world.show(factory, scene),
    /** The front door. */
    begin,
    /** Follow a build as it happens. `missed` is what happened before this page was open. */
    live(missed = []) {
      reset();
      b.live = true;
      b.began = performance.now() - (missed.at(-1)?.t ?? 0);
      missed.forEach(feed);
      if (missed.some((event) => event.type === "chosen")) factory.settle(), world.refresh(true);
    },
    feed,
    /** How it ended, without the show. */
    still(events) {
      reset();
      events.forEach(feed);
      factory.settle();
      world.refresh(true);
    },
    async replay(events) {
      reset();
      const mine = run;
      note.replaceChildren(h("button", { type: "button", className: "link", onclick: () => this.still(events) }, "Skip to the end"));
      let before = 0;
      for (const event of events) {
        const gap = calm.matches ? 0 : Math.min(900, (event.t - before) / (PACE[event.type] ?? 4));
        before = event.t;
        if (gap > 4) await sleep(gap);
        // Hold what comes next until the machines are ready for it, or there'd be nothing to see.
        const waits = { writing: "writing", described: "writing", decided: "trying", testing: "packing" }[event.type];
        while (waits && run === mine && !calm.matches && ORDER.indexOf(s().phase) < ORDER.indexOf(waits)) await sleep(60);
        if (run !== mine) return;
        feed(event);
      }
    },
    phase: () => s().phase,
    /** The server became usable. */
    ready: () => world.refresh(calm.matches),
  };
}
