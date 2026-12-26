import { copy, h } from "./dom.js";

const PAGE = 40;
const kind = (value) => (value === null ? "null" : typeof value);
const size = (value) => (Array.isArray(value) ? `[${value.length}]` : `{${Object.keys(value).length}}`);

/** The model gets compact JSON, sometimes followed by a note after a blank line. */
export function parseResult(text) {
  const [head, ...rest] = text.split("\n\n");
  for (const [json, note] of [[text, ""], [head, rest.join("\n\n")]]) {
    try {
      const value = JSON.parse(json);
      if (value && typeof value === "object") return { value, note };
    } catch {}
  }
  return undefined;
}

/** A tree that builds branches as they're opened, and opens the outer ones until about a screen is filled. */
export function jsonTree(value, rows = 34) {
  let budget = rows;
  let order = 0;

  const line = (key, item) => {
    const label = key === undefined ? [] : [h("span", { className: "k" }, key)];
    if (kind(item) !== "object") {
      const shown = typeof item === "string" ? `"${item}"` : String(item);
      return h("button", { type: "button", className: "leaf", title: "Copy this value", onclick: () => copy(String(item), `Copied ${String(item).slice(0, 60)}`) }, ...label, h("span", { className: `v ${kind(item)}` }, shown));
    }
    const inside = h("div", { className: "inside" });
    const entries = Array.isArray(item) ? item.map((child, index) => [String(index), child]) : Object.entries(item);
    let built = 0;
    const more = () => {
      const next = entries.slice(built, built + PAGE);
      built += next.length;
      inside.querySelector(":scope > .rest")?.remove();
      inside.append(...next.map(([name, child]) => fresh(line(name, child))));
      if (built < entries.length) inside.append(h("button", { type: "button", className: "rest", onclick: more }, `Show ${Math.min(PAGE, entries.length - built)} more of ${entries.length - built}`));
    };
    const node = h("details", { ontoggle: () => node.open && !built && more() }, h("summary", {}, ...label, h("span", { className: "count" }, size(item))), inside);
    // Skip noise such as JSON-LD contexts, and spend the first screen on data.
    if (entries.length && budget > 0 && !String(key).startsWith("@")) {
      budget -= Math.min(entries.length, PAGE);
      more();
      node.open = true;
    }
    return node;
  };

  const fresh = (node) => {
    if (order < 40) {
      node.classList.add("fresh");
      node.style.animationDelay = `${order++ * 11}ms`;
    }
    return node;
  };
  const tree = h("div", { className: "json" }, line(undefined, value));
  order = 40;
  return tree;
}

export function resultView(text, isError) {
  const parsed = isError ? undefined : parseResult(text);
  if (!parsed) return h("pre", { className: isError ? "raw bad" : "raw" }, text || "(empty)");
  return h("div", {}, jsonTree(parsed.value), parsed.note && h("p", { className: "idle" }, parsed.note));
}
