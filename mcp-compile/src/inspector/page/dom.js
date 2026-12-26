export const $ = (id) => document.getElementById(id);
export const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const EASE = "cubic-bezier(.2, .8, .2, 1)";
/** A damped spring as a CSS easing, so the browser can run it without us. More `swing` overshoots further. */
const spring = (swing) => `linear(${Array.from({ length: 41 }, (_, step) => (step === 40 ? 1 : 1 - Math.exp((-7 * step) / 40) * Math.cos((swing * step) / 40)).toFixed(4)).join(", ")})`;
export const SPRING = spring(8);
export const SETTLE = spring(4);
document.documentElement.style.setProperty("--spring", SPRING);
document.documentElement.style.setProperty("--settle", SETTLE);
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

/** A number whose digits roll into place like a mechanical counter. */
export function counter() {
  const node = h("b", { className: "counter", role: "img" });
  const reel = () => h("span", { className: "digit", "aria-hidden": "true" }, h("span", {}, Array.from({ length: 10 }, (_, digit) => h("i", {}, digit))));
  let shown = "";
  node.set = (value, instant) => {
    const text = typeof value === "number" ? value.toLocaleString("en-US") : value;
    if (text === shown) return;
    shown = text;
    node.setAttribute("aria-label", text);
    node.classList.toggle("still", Boolean(instant) || calm.matches);
    // Line columns up from the right, so 999 → 1,000 adds one at the front.
    while (node.children.length > text.length) node.firstChild.remove();
    [...text].reverse().forEach((character, place) => {
      const isDigit = /\d/.test(character);
      let column = node.children[node.children.length - 1 - place];
      if (!column || column.classList.contains("digit") !== isDigit) {
        const next = isDigit ? reel() : h("span", { className: "point", "aria-hidden": "true" });
        if (column) column.replaceWith(next);
        else node.prepend(next);
        column = next;
        if (isDigit) column.offsetWidth; // start from 0, so a new column rolls too
      }
      if (isDigit) column.firstChild.style.translate = `0 ${-character * 10}%`;
      else column.textContent = character;
    });
  };
  return node;
}

/** The signature move: a tile floods the thing it belongs to with its colour, then draws back. */
export function flood(node, ms = 720, delay = 0) {
  if (calm.matches) return Promise.resolve();
  const filled = { clipPath: "inset(0)" };
  setTimeout(() => node.classList.add("flooded"), delay + ms * 0.24);
  setTimeout(() => node.classList.remove("flooded"), delay + ms * 0.68);
  return node.animate([{ ...filled, offset: 0.32 }, { ...filled, offset: 0.62 }], { duration: ms, delay, easing: "cubic-bezier(.45, 0, .15, 1)", pseudoElement: "::before" }).finished.catch(() => {});
}

/** Words come up from behind a line, one after another. */
export function rise(node, text, { step = 34, ms = 620, delay = 0 } = {}) {
  const words = text.split(/(\s+)/).map((word) => (word.trim() ? h("span", { className: "word" }, word) : word));
  node.replaceChildren(...words);
  if (calm.matches) return;
  const hidden = { clipPath: "inset(0 -10% 100% -10%)", translate: "0 55%" };
  words.filter((word) => word.animate).forEach((word, index) => word.animate([hidden, { clipPath: "inset(-20% -10% -30% -10%)", translate: "0 0" }], { duration: ms, delay: delay + index * step, easing: EASE, fill: "backwards" }));
}

/** Send tiles along an SVG path, one behind the other. Resolves when the first arrives. */
export async function travel(parent, className, path, ms = 620) {
  if (calm.matches) return;
  for (const place of [0, 1, 2, 3]) {
    const tile = h("i", { className: `courier ${className}` });
    parent.append(tile);
    // Sized, not scaled: CSS applies `scale` before the offset, which would shrink the path too.
    const size = `${18 - place * 3.6}px`;
    Object.assign(tile.style, { offsetPath: `path("${path}")`, offsetRotate: "0deg", width: size, height: size, opacity: 1 - place * 0.2 });
    tile.animate([{ offsetDistance: "0%" }, { offsetDistance: "100%" }], { duration: ms, delay: place * 42, fill: "both", easing: "cubic-bezier(.6, 0, .3, 1)" }).finished.then(() => tile.remove(), () => {});
  }
  await sleep(ms);
}

/** Throw a tile from one point to another in an arc, with a short tail. Resolves when it lands. */
export async function courier(parent, className, from, to, { size = 22, ms = 620 } = {}) {
  if (calm.matches) return;
  const tiles = [0, 1, 2, 3, 4].map((place) => {
    const tile = h("i", { className: `courier ${className}` });
    parent.append(tile);
    const timing = { duration: ms, delay: place * 26, fill: "both" };
    const scale = (size - place * 3.4) / 22;
    tile.style.opacity = 1 - place * 0.19;
    tile.animate([{ transform: `translateX(${from.x - 11}px)` }, { transform: `translateX(${to.x - 11}px)` }], { ...timing, easing: "cubic-bezier(.3, .1, .3, 1)" });
    tile.animate([{ transform: `translateY(${from.y - 11}px) scale(${scale})` }, { transform: `translateY(${to.y - 11}px) scale(${scale})` }], { ...timing, easing: "cubic-bezier(.7, 0, .8, .7)", composite: "add" });
    return tile;
  });
  await sleep(ms);
  tiles[0].remove();
  setTimeout(() => tiles.forEach((tile) => tile.remove()), 110);
}
