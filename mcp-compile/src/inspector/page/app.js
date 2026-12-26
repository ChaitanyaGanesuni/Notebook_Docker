import { $, api, calm, h, stream } from "./dom.js";
import { createAsk } from "./ask.js";
import { createConnect, createPalette } from "./palette.js";
import { createStage } from "./stage.js";
import { createWorkbench } from "./workbench.js";

const mac = navigator.platform.startsWith("Mac");
const state = { server: undefined, mode: "live", view: undefined, tool: undefined, openTool, openView };
const views = {};
const view = $("view");

const stage = createStage({ onTool: (name) => state.server && openTool(name), onTools: () => openView("tools"), onAsk: () => openView("ask") });

/** Swap views; between the build and the workbench each card turns into its row in the list. */
function swap(change) {
  if (!document.startViewTransition || calm.matches || document.hidden) return change();
  const names = () => {
    const shown = view.contains(stage.root) ? stage.cards() : view.contains(views.tools?.root ?? null) ? views.tools.rows() : new Map();
    if (shown.size > 60) return [];
    return [...shown].map(([name, node]) => ((node.style.viewTransitionName = `tool-${name}`), node));
  };
  let named = names();
  const clear = () => named.forEach((node) => (node.style.viewTransitionName = ""));
  const transition = document.startViewTransition(() => {
    clear();
    change();
    named = names();
  });
  transition.finished.finally(clear);
}

function openView(name) {
  if (state.view === name) return;
  swap(() => {
    state.view = name;
    if (name === "tools" && !state.tool) state.tool = state.server.tools.find((tool) => tool.annotations?.readOnlyHint && Object.keys(tool.inputSchema.properties ?? {}).length) ?? state.server.tools[0];
    if (name === "tools") views.tools.open(state.tool);
    view.replaceChildren(name === "build" ? stage.root : views[name].root);
    if (name === "build") stage.refit();
    if (name === "ask") views.ask.focus();
    for (const button of $("tabs").children) button.setAttribute("aria-current", button.dataset.view === name ? "page" : "false");
    remember();
  });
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
  document.querySelector(".switch").dataset.at = mode;
  for (const button of document.querySelectorAll("[data-mode]")) button.setAttribute("aria-pressed", button.dataset.mode === mode);
  views.tools?.refresh();
}

function sorry(title, text) {
  view.replaceChildren(h("div", { className: "sorry" }, h("h1", {}, title), h("p", {}, text)));
}

async function load() {
  const response = await api("/api/server");
  const body = await response.json();
  if (!response.ok) throw new Error(body.error);
  if (body.building) return undefined;
  state.server = body;
  document.title = `${body.title}, MCP inspector`;
  $("service").textContent = body.title;
  views.tools = createWorkbench(state);
  views.ask = createAsk(state);
  const connect = createConnect(state);
  const replay = () => {
    openView("build");
    stage.replay(body.build);
  };
  const palette = createPalette(state, () => [
    { label: "Ask Claude", hint: "Try the server with a question", run: () => openView("ask") },
    { label: "Connect", hint: "Claude Desktop, Cursor, Claude Code", run: connect },
    { label: "Use sample data", hint: "No network, no credentials", run: () => setMode("mock") },
    { label: "Use the live API", hint: body.baseUrl, run: () => setMode("live") },
    ...(body.build.length ? [{ label: "Replay the build", hint: "With the waits shortened", run: replay }] : []),
  ]);
  $("palette-key").textContent = mac ? "⌘K" : "Ctrl K";
  $("open-palette").addEventListener("click", palette);
  $("open-connect").addEventListener("click", connect);
  $("tabs").addEventListener("click", (event) => event.target.dataset.view && openView(event.target.dataset.view));
  document.querySelector(".switch").addEventListener("click", (event) => event.target.dataset.mode && setMode(event.target.dataset.mode));
  $("tabs").querySelector("[data-view=build]").hidden = !body.build.length;
  document.addEventListener("keydown", (event) => {
    if (event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey)) return event.preventDefault(), palette();
    if (event.key !== "/" || event.target.closest("input, textarea, select, dialog") || state.view !== "tools") return;
    event.preventDefault();
    views.tools.focusFilter();
  });
  setMode("live");
  $("tabs").hidden = $("bar-end").hidden = false;
  return body;
}

/** The build is still going: follow it, then hand over to the workbench. */
async function watch() {
  document.title = "Building, MCP inspector";
  $("mark").classList.add("busy");
  stage.goLive();
  view.replaceChildren(stage.root);
  let ended = false;
  const missed = [];
  let caughtUp = false;
  await stream(await api("/api/events"), (event) => {
    if (event.type === "caught-up") {
      caughtUp = true;
      // Opened early: play it from the top. Opened late: jump to where the build is.
      const late = missed.some((item) => item.type === "chosen");
      return missed.forEach((item) => stage.push(item, late));
    }
    if (event.type === "ready" || event.type === "failed") ended = true;
    if (event.type === "ready") return;
    if (caughtUp) stage.push(event);
    else missed.push(event);
  });
  if (!ended) stage.push({ type: "failed", message: "The compiler stopped before it finished. The terminal has the details." });
  const server = ended ? await load().catch(() => undefined) : undefined;
  await stage.ready();
  $("mark").classList.remove("busy");
  if (!server) return stage.root.querySelector(".finish")?.remove();
  state.view = "build";
  $("tabs").querySelector("[data-view=build]").setAttribute("aria-current", "page");
}

try {
  if (!(await load())) await watch();
  else {
    if (state.server.build.length) stage.show(state.server.build);
    const [, name] = /^#tool=(.+)$/.exec(location.hash) ?? [];
    const wanted = location.hash.slice(1);
    state.tool = state.server.tools.find((tool) => tool.name === name);
    openView(["ask", "build"].includes(wanted) ? wanted : "tools");
  }
} catch (error) {
  sorry("Not connected", error.message === "Failed to fetch" ? "The inspector isn't running. Start it again from the terminal." : error.message);
}
