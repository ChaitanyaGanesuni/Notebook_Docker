export const $ = (id) => document.getElementById(id);
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const EASE = "cubic-bezier(.2, .8, .2, 1)";
export const count = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
export const seconds = (ms) => `${(ms / 1000).toFixed(1)}s`;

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
export const CHECK = "M2.5 8.5 6.5 12.5 13.5 4";
export const COPY = "M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3";

export const method = (name) => `m m-${/^(GET|POST|PUT|PATCH|DELETE)$/.test(name) ? name : "other"}`;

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
/** The logo moves while anything is in flight. */
export async function busy(task) {
  $("mark").classList.toggle("busy", ++working > 0);
  try {
    return await task;
  } finally {
    $("mark").classList.toggle("busy", --working > 0);
  }
}
