import { $, api, arrive, h, stream } from "./dom.js";
import { createAsk } from "./ask.js";
import { createBuild } from "./build.js";
import { createConnect, createPalette } from "./palette.js";
import { learnColours } from "./parts.js";
import { createWorkbench } from "./workbench.js";
import { createWorld } from "./world.js";

const mac = navigator.platform.startsWith("Mac");
const state = { server: undefined, mode: "live", view: undefined, tool: undefined, canBuild: true, openTool, openView };
const view = $("view");
const world = createWorld();
let views = {};
let palette, connect;

const STOPPED = "The inspector isn't running. Start it again from the terminal.";
const build = createBuild(world, {
  ready: () => Boolean(state.server),
  canBuild: () => state.canBuild,
  ask: () => openView("ask"),
  tools: () => openView("tools"),
  connect: () => connect(),
  openTool,
  build: startBuild,
  open: openEarlier,
});

function show(name) {
  state.view = name;
  const next = name === "build" ? build : views[name];
  document.body.dataset.view = name;
  view.replaceChildren(next.root);
  next.show();
  for (const button of $("tabs").children) button.setAttribute("aria-current", button.dataset.view === name ? "page" : "false");
}

function openView(name) {
  if (state.view === name) return;
  if (name === "tools") {
    state.tool ??= state.server.tools.find((tool) => tool.annotations?.readOnlyHint && Object.keys(tool.inputSchema.properties ?? {}).length) ?? state.server.tools[0];
    views.tools.open(state.tool);
  }
  // Coming back to the build after starting a new one that never ran: show the server that's open.
  if (name === "build" && build.phase() === "idle" && state.server.build.length) build.still(state.server.build);
  show(name);
  if (name === "ask") views.ask.focus();
  if (name !== "build") arrive(view.firstChild, { from: "translateY(14px)", ms: 500 });
  remember();
}

function openTool(name) {
  const tool = state.server.tools.find((item) => item.name === name);
  if (!tool) return;
  state.tool = tool;
  if (state.view !== "tools") return openView("tools");
  views.tools.open(tool);
  remember();
}

const remember = () => history.replaceState(null, "", `#${state.view === "tools" ? `tool=${state.tool.name}` : state.view}`);

function setMode(mode) {
  state.mode = mode;
  for (const button of document.querySelectorAll("[data-mode]")) button.setAttribute("aria-pressed", button.dataset.mode === mode);
  views.tools?.refresh();
}

function sorry(title, text) {
  view.replaceChildren(h("main", { className: "sorry" }, h("h1", {}, title), h("p", {}, text)));
}

/** Make the open server's tools usable. Returns what the inspector is doing instead if there isn't one. */
async function load() {
  const response = await api("/api/server");
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  if (body.building || body.idle) return body;
  Object.assign(state, { server: body, tool: undefined, canBuild: body.canBuild });
  document.title = body.title;
  $("service").textContent = body.title;
  learnColours((body.build.find((event) => event.type === "read")?.endpoints ?? body.tools.map((tool) => [tool.method, tool.path])).map(([, path]) => path));
  views = { tools: createWorkbench(state, world), ask: createAsk(state, world) };
  connect = createConnect(state);
  palette = createPalette(state, () => [
    { label: "Ask Claude", hint: "Try the server with a question", run: () => openView("ask") },
    { label: "Connect", hint: "Claude Desktop, Cursor, Claude Code", run: connect },
    { label: "Use sample data", hint: "No network, no credentials", run: () => setMode("mock") },
    { label: "Use the live API", hint: body.baseUrl, run: () => setMode("live") },
    ...(body.canBuild ? [{ label: "Build another API", hint: "Paste a link", run: startOver }] : []),
    ...(body.build.length ? [{ label: "Replay the build", hint: "With the waits shortened", run: replay }] : []),
  ]);
  $("tabs").querySelector("[data-view=build]").hidden = !body.build.length;
  $("tabs").hidden = $("switch").hidden = $("open-palette").hidden = $("open-connect").hidden = false;
  $("open-new").hidden = !body.canBuild;
  setMode(state.mode);
  return body;
}

function replay() {
  if (state.view !== "build") show("build");
  void build.replay(state.server.build);
}

function startOver() {
  if (state.view !== "build") show("build");
  build.begin();
}

/** Follow the build that's running, then make its tools usable. */
async function follow() {
  document.title = "Building";
  $("tabs").hidden = $("switch").hidden = $("open-palette").hidden = $("open-connect").hidden = $("open-new").hidden = true;
  $("service").textContent = "mcp-compile";
  state.server = undefined;
  if (state.view !== "build") show("build");
  $("mark").classList.add("busy");
  const missed = [];
  let caughtUp = false;
  let failed = false;
  try {
    await stream(await api("/api/events"), (event) => {
      failed ||= event.type === "failed";
      if (event.type === "caught-up") return (caughtUp = true), build.live(missed);
      if (event.type === "ready") return;
      if (caughtUp) build.feed(event);
      else missed.push(event);
    });
    const body = await load();
    if (!failed && state.server !== body) throw new Error();
  } catch {
    if (!failed) build.feed({ type: "failed", message: state.server ? STOPPED : "The compiler stopped before it finished. The terminal has the details.", t: 0 });
  }
  if (failed) document.title = "Build failed";
  $("mark").classList.remove("busy");
  $("tabs").querySelector("[data-view=build]").setAttribute("aria-current", "page");
  build.ready();
  history.replaceState(null, "", "#build");
}

/** Resolves to what's wrong, if the build can't even start. */
async function startBuild(request) {
  try {
    const response = await api("/api/build", request);
    if (!response.ok) return (await response.json()).error;
  } catch {
    return STOPPED;
  }
  void follow();
}

async function openEarlier(dir) {
  const response = await api("/api/open", { dir }).catch(() => undefined);
  if (!response?.ok) return;
  const body = await load();
  if (!body.build.length) return openView("tools");
  if (state.view !== "build") show("build");
  build.still(body.build);
  remember();
}

$("palette-key").textContent = mac ? "⌘K" : "Ctrl K";
$("open-palette").addEventListener("click", () => palette());
$("open-connect").addEventListener("click", () => connect());
$("open-new").addEventListener("click", startOver);
$("tabs").addEventListener("click", (event) => {
  const name = event.target.closest("[data-view]")?.dataset.view;
  if (!name) return;
  if (name === "build" && state.view === "build" && build.phase() === "idle") return build.still(state.server.build);
  openView(name);
});
$("switch").addEventListener("click", (event) => event.target.dataset.mode && setMode(event.target.dataset.mode));
document.addEventListener("keydown", (event) => {
  if (!state.server) return;
  if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) return event.preventDefault(), palette();
  if (event.key !== "/" || event.target.closest("input, textarea, select, dialog") || state.view !== "tools") return;
  event.preventDefault();
  views.tools.focusFilter();
});

try {
  const body = await load();
  if (body.building) await follow();
  else if (body.idle) show("build"), build.begin();
  else {
    const [, name] = /^#tool=(.+)$/.exec(location.hash) ?? [];
    const wanted = location.hash.slice(1);
    state.tool = body.tools.find((tool) => tool.name === name);
    openView(name || (wanted !== "ask" && !body.build.length) ? "tools" : wanted === "ask" ? "ask" : "build");
  }
} catch (error) {
  sorry("Not connected", error.message === "Failed to fetch" ? STOPPED : error.message);
}
