import { colourIndex } from "./parts.js";

export const $ = (id) => document.getElementById(id);
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const EASE = "cubic-bezier(.2, .8, .2, 1)";
/** A damped spring as a CSS easing, so the browser can run it without us. */
export const SPRING = `linear(${Array.from({ length: 41 }, (_, step) => (step === 40 ? 1 : 1 - Math.exp((-6.5 * step) / 40) * Math.cos((8 * step) / 40)).toFixed(4)).join(", ")})`;
document.documentElement.style.setProperty("--spring", SPRING);
export const count = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const seconds = (ms) => (ms < 95 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)}s`);

const token = new URLSearchParams(location.search).get("token");
export const api = (path, body) =>
  fetch(path, { method: body ? "POST" : "GET", headers: { "x-inspector-token": token, "content-type": "application/json" }, body: body && JSON.stringify(body) });

/** Read a newline-delimited JSON response as it arrives. */
export async function stream(response, onItem) {
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let pending = "";
  for (let chunk; !(chunk = await reader.read()).done; ) {
    const lines = (pending + chunk.value).split("\n");
    pending = lines.pop();
    for (const line of lines) if (line) onItem(JSON.parse(line));
  }
}

/** Element builder. Text always goes in as text: API docs and API responses are untrusted. */
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined) continue;
    if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key.includes("-") || key === "role") node.setAttribute(key, value);
    else node[key] = value;
  }
  node.append(...children.flat().filter((child) => child != null && child !== false));
  return node;
}

export function icon(path) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 16 16");
  svg.setAttribute("aria-hidden", "true");
  const shape = document.createElementNS("http://www.w3.org/2000/svg", "path");
  shape.setAttribute("d", path);
  svg.append(shape);
  return svg;
}
/** A tool's box, in the colour it has in the factory. */
export const crate = (path) => h("i", { className: `crate c${colourIndex(path)}`, "aria-hidden": "true" });
export const CHECK = "M2.5 8.5 6.5 12.5 13.5 4";
export const COPY = "M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3";

/** `github_list_issues` → `list_issues`. Every tool shares the prefix, so lists read better without it. */
export const shortName = (name, tools) => {
  const prefix = /^[a-z0-9]+_/.exec(name)?.[0] ?? "";
  return prefix && tools.length > 1 && tools.every((tool) => tool.name.startsWith(prefix)) ? name.slice(prefix.length) : name;
};
/** Let long names wrap after an underscore instead of mid-word. */
export const breakable = (name) => name.split("_").flatMap((part, index) => (index ? ["_", h("wbr"), part] : [part]));

/** Text with `code` spans as elements. */
export const coded = (text) => text.split(/(`[^`\n]+`)/g).map((part) => (/^`.+`$/.test(part) ? h("code", {}, part.slice(1, -1)) : part));

/** A description's first line without the Markdown that docs are written in. */
export const gist = (text) => text.split("\n")[0].replace(/>\s*(\[!\w+\])?/g, "").replace(/\*\*|`/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim();

export function toast(text) {
  const node = h("div", { className: "toast" }, text);
  $("toasts").append(node);
  setTimeout(() => node.classList.add("gone"), 3200);
  setTimeout(() => node.remove(), 3500);
}

export async function copy(text, what = "Copied") {
  try {
    await navigator.clipboard.writeText(text);
    toast(what);
  } catch {
    toast("The browser didn't allow copying.");
  }
}

let working = 0;
/** The logo hops while anything is in flight. */
export async function busy(task) {
  $("mark").classList.toggle("busy", ++working > 0);
  try {
    return await task;
  } finally {
    $("mark").classList.toggle("busy", --working > 0);
  }
}

/** Set text without touching the page when nothing changed, because some of it is set on every frame. */
export const say = (node, text) => node.textContent !== String(text) && (node.textContent = text);

/** Something new springs into place. */
export function arrive(node, { from = "translateY(26px) scale(.94)", ms = 700, delay = 0 } = {}) {
  if (!calm.matches && node.animate) node.animate([{ transform: from, opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: "none", opacity: 1 }], { duration: ms, delay, easing: SPRING, fill: "backwards" });
  return node;
}
/** `36000` → `36 seconds`. */
export const duration = (ms) => (ms < 1000 ? "under a second" : ms < 90_000 ? count(Math.round(ms / 1000), "second") : `${Math.floor(ms / 60_000)} min ${Math.round((ms % 60_000) / 1000)} s`);
