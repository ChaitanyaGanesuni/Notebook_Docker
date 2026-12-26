import { api, breakable, busy, calm, coded, COPY, copy, count, counter, EASE, flood, h, icon, method, shortName } from "./dom.js";
import { parseResult, resultView } from "./json.js";

const typeOf = (schema) => (schema.enum ? "choice" : schema.anyOf ? schema.anyOf.map(typeOf).join(" or ") : [schema.type ?? "any"].flat().join(" or "));
const effect = ({ annotations = {} }) => (annotations.readOnlyHint ? "Read-only" : annotations.destructiveHint ? "Changes or deletes data" : "Adds data");

/** Field text → JSON value. Anything that isn't clearly a string is parsed, falling back to the raw text. */
function parseValue(text, schema) {
  const types = [schema.type].flat();
  if (types.includes("string") && !schema.anyOf && !types.some((type) => ["object", "array", "integer", "number"].includes(type))) return text;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

export function createWorkbench(state) {
  const { server } = state;
  const drafts = new Map(); // tool name → argument text, so switching tools keeps what was typed
  const results = new Map(); // tool name → its last result, for the same reason
  const spec = new Map(server.build.flatMap((event) => (event.type === "chosen" ? event.tools.map((tool) => [tool.name, tool.spec]) : [])));
  const rewritten = new Set(server.build.flatMap((event) => (event.type === "described" ? event.tools.map((tool) => tool.name) : [])));
  const known = new Map(server.tools.map((tool) => [tool.name, tool]));

  const filter = h("input", { type: "search", id: "filter", placeholder: `Filter ${count(server.tools.length, "tool")}`, "aria-label": "Filter tools", autocomplete: "off" });
  const list = h("ul");
  const work = h("main", { className: "work" });
  const root = h("div", { className: "bench" }, h("nav", { className: "side", "aria-label": "Tools" }, h("label", {}, icon("M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9ZM10.4 10.4 14 14"), filter, h("kbd", {}, "/")), list), work);
  let refresh = () => {};

  const rows = new Map(server.tools.map((tool) => {
    const button = h("button", { type: "button", className: method(tool.method), title: tool.title, onclick: () => state.openTool(tool.name) }, h("i"), h("span", {}, ...breakable(shortName(tool.name, server.tools))));
    return [tool.name, button];
  }));
  const shown = () => {
    const wanted = filter.value.toLowerCase().split(/\s+/).filter(Boolean);
    return server.tools.filter((tool) => wanted.every((word) => `${tool.name} ${tool.title} ${tool.description} ${tool.method}`.toLowerCase().includes(word)));
  };
  const renderList = () => {
    const matches = shown();
    list.replaceChildren(...(matches.length ? matches.map((tool) => h("li", {}, rows.get(tool.name))) : [h("li", { className: "none" }, "No tool matches that.")]));
  };
  filter.addEventListener("input", renderList);
  filter.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && shown()[0]) state.openTool(shown()[0].name);
    if (event.key === "Escape") (filter.value = ""), renderList(), filter.blur();
  });
  root.firstChild.addEventListener("keydown", (event) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const matches = shown();
    const at = matches.findIndex((tool) => tool === state.tool);
    const next = matches[Math.min(matches.length - 1, Math.max(0, at + step))];
    if (next && next !== state.tool) state.openTool(next.name);
    rows.get(next?.name)?.focus();
  });

  /** Descriptions name sibling tools; make those names go there. */
  const linked = (text) => text.split(/(`[^`]+`|\b[a-z0-9]+(?:_[a-z0-9]+)+\b)/g).map((part) => {
    const word = part.replaceAll("`", "");
    if (known.has(word) && word !== state.tool.name) return h("button", { type: "button", onclick: () => state.openTool(word) }, word);
    return part.startsWith("`") && part.length > 2 ? h("code", {}, word) : part;
  });

  function face(tool) {
    const says = h("div", { className: "says" });
    const fill = (text) => says.replaceChildren(...text.split("\n").filter(Boolean).map((line) => h("p", {}, ...linked(line))));
    fill(tool.description);
    const versions = h("div", { className: "versions" });
    const all = h("button", {
      type: "button",
      className: "all",
      "aria-expanded": false,
      onclick: () => {
        const before = says.offsetHeight;
        const open = says.classList.toggle("open");
        all.setAttribute("aria-expanded", open);
        all.textContent = open ? "Show less" : "Read all of it";
        if (!calm.matches) says.animate([{ maxHeight: `${before}px` }, { maxHeight: `${says.offsetHeight}px` }], { duration: 320, easing: EASE });
      },
    }, "Read all of it");
    /** Only offer to open what doesn't fit. */
    const measure = () => {
      const cut = says.classList.contains("open") || says.scrollHeight > says.clientHeight + 2;
      says.classList.toggle("cut", cut);
      all.hidden = !cut;
    };
    if (rewritten.has(tool.name) && spec.get(tool.name)) {
      const options = [["Written by Claude", tool.description], ["From the docs", spec.get(tool.name)]];
      versions.setAttribute("role", "group");
      versions.setAttribute("aria-label", "Description version");
      versions.append(...options.map(([label, text], index) => h("button", {
        type: "button",
        "aria-pressed": index === 0,
        onclick: (event) => {
          for (const button of versions.querySelectorAll("[aria-pressed]")) button.setAttribute("aria-pressed", button === event.currentTarget);
          fill(text);
          measure();
          says.classList.remove("enter");
          requestAnimationFrame(() => says.classList.add("enter"));
        },
      }, label)));
    }
    versions.append(all);
    requestAnimationFrame(measure);
    return h("div", { className: `face ${method(tool.method)}` }, h("div", { className: "enter" },
      h("div", { className: "who" },
        h("h2", {}, tool.title || tool.name),
        h("div", { className: "where" }, h("button", { type: "button", className: "copy", title: "Copy the tool's name", onclick: () => copy(tool.name, `Copied ${tool.name}`) }, h("span", {}, ...breakable(tool.name)), icon(COPY)), h("span", {}, `${tool.method} ${tool.path}`)),
        h("span", { className: "effect" }, effect(tool))),
      h("div", {}, says, versions),
    ));
  }

  function control(name, schema, draft, changed) {
    const id = `arg-${name}`;
    const value = draft[name] ?? "";
    const options = schema.enum?.filter((option) => option !== "") ?? (schema.type === "boolean" ? [true, false] : undefined);
    if (options && options.length <= 5) {
      const group = h("div", { className: "chips", role: "group", "aria-label": name, id }, options.map((option) => h("button", {
        type: "button",
        "aria-pressed": String(option) === value,
        onclick: (event) => {
          const on = event.currentTarget.getAttribute("aria-pressed") === "true";
          for (const button of group.children) button.setAttribute("aria-pressed", !on && button === event.currentTarget);
          changed(on ? "" : String(option));
        },
      }, String(option))));
      return group;
    }
    let input;
    if (options) input = h("select", {}, h("option", { value: "" }, "not set"), options.map((option) => h("option", { value: String(option) }, String(option))));
    else if (["object", "array"].includes(schema.type) || schema.anyOf) input = h("textarea", { rows: Math.min(10, Math.max(2, value.split("\n").length)), placeholder: schema.type === "array" ? "[ ]" : "JSON", spellcheck: false });
    else input = h("input", { type: "text", inputMode: ["integer", "number"].includes(schema.type) ? "decimal" : "text", placeholder: schema.default !== undefined ? `default: ${schema.default}` : "", autocomplete: "off", spellcheck: false });
    input.id = id;
    input.value = value;
    input.addEventListener("input", () => changed(input.value));
    return input;
  }

  /** The exact request the server would send, from the server's own code, with the arguments picked out. */
  function requestView(tool) {
    const node = h("div", { className: `request ${method(tool.method)}` });
    let last = [];
    let latest = 0;
    let timer;
    const paint = ({ method: verb, url, body, problem, credentials }) => {
      if (problem) return node.replaceChildren(problem);
      const target = new URL(url);
      const marked = [];
      const mark = (text, empty) => {
        const isNew = !empty && last[marked.length] !== text;
        marked.push(text);
        return h("mark", { className: empty ? "empty" : isNew ? "new" : "" }, text);
      };
      const decode = (text) => {
        try {
          return decodeURIComponent(text);
        } catch {
          return text;
        }
      };
      const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pieces = tool.path.split("?")[0].split(/\{[^{}]*\}/);
      const match = new RegExp(`^(.*?)${pieces.map(literal).join("(.+?)")}$`).exec(decode(target.pathname));
      const pathParts = match ? [match[1], ...pieces.flatMap((piece, index) => (index ? [mark(match[index + 1], /^\{.*\}$/.test(match[index + 1])), piece] : [piece]))] : [target.pathname];
      const query = [...target.searchParams].flatMap(([key, value], index) => [index ? "&" : "?", `${key}=`, mark(value)]);
      node.replaceChildren(h("b", {}, verb), target.origin, ...pathParts, ...query, body ? h("pre", {}, parseResult(body) ? JSON.stringify(JSON.parse(body), null, 2) : body) : "");
      if (credentials.length) node.append(h("pre", {}, `Also sends ${credentials.join(" or ")} from .env when it's set.`));
      last = marked;
    };
    const update = (args, wait = 110) => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const mine = ++latest;
        const response = await api("/api/preview", { name: tool.name, arguments: args }).catch(() => undefined);
        if (response?.ok && mine === latest) paint(await response.json());
      }, wait);
    };
    return { node, update };
  }

  /** The time taken, rolling up from zero when it's new. */
  function clock(ms, fresh) {
    const node = counter();
    node.set(fresh ? "0".repeat(String(ms).length) : ms, true);
    if (fresh) requestAnimationFrame(() => requestAnimationFrame(() => node.set(ms)));
    return node;
  }

  function outcome(tool, { result, ms, error }, fresh) {
    const text = error ?? result.content.map((item) => item.text ?? "").join("\n");
    const failed = Boolean(error || result.isError);
    const images = error ? [] : result.content.filter((item) => item.type === "image");
    const body = h("div");
    let raw = false;
    const draw = () => body.replaceChildren(...images.map((item) => h("img", { className: "shot", src: `data:${item.mimeType};base64,${item.data}`, alt: "Image returned by the tool" })), ...(text || !images.length ? [raw ? h("pre", { className: "raw" }, text) : resultView(text, failed)] : []));
    draw();
    const canToggle = !failed && parseResult(text);
    return [
      h("div", { className: "outcome", role: "status" },
        ...(failed ? [h("b", {}, "Failed")] : ms === undefined ? [] : [clock(ms, fresh), h("span", {}, "ms")]),
        !error && h("span", { className: "soft" }, `${failed ? `after ${ms.toLocaleString()} ms` : `about ${count(Math.ceil(text.length / 4), "token")} for the agent to read`}`),
        h("span", { className: "end" },
          canToggle && h("button", { type: "button", className: "link", onclick: (event) => ((raw = !raw), (event.currentTarget.textContent = raw ? "As a tree" : "As sent"), draw()) }, "As sent"),
          text && h("button", { type: "button", className: "link", onclick: () => copy(text, "Copied the result") }, "Copy"))),
      body,
    ];
  }

  function open(tool) {
    const properties = Object.entries(tool.inputSchema.properties ?? {});
    const required = new Set(tool.inputSchema.required ?? []);
    if (!drafts.has(tool.name)) drafts.set(tool.name, Object.fromEntries(Object.entries(tool.example).map(([name, value]) => [name, typeof value === "string" ? value : JSON.stringify(value, null, 2)])));
    const draft = drafts.get(tool.name);
    const writes = !tool.annotations?.readOnlyHint;
    const collect = () => Object.fromEntries(properties.filter(([name]) => (draft[name] ?? "") !== "").map(([name, schema]) => [name, parseValue(draft[name], schema)]));

    const preview = requestView(tool);
    preview.update(collect(), 0);
    const wire = h("div", { className: `wire ${method(tool.method)}`, "aria-hidden": "true" }, h("span", {}, "You"), h("i"), h("span", { title: server.name }, server.name), h("i"), h("span"));
    const output = h("div");
    const go = h("button", { type: "submit", className: "solid" });
    const note = h("span", { className: "soft" });
    let armed;
    const disarm = () => {
      clearTimeout(armed);
      armed = undefined;
      label();
    };
    const label = () => {
      go.classList.toggle("danger", Boolean(armed));
      go.textContent = armed ? "Yes, change real data" : state.mode === "mock" ? "Run on sample data" : "Run";
      note.textContent = armed ? "" : state.mode === "mock" ? "Nothing leaves this computer" : writes ? "This can change real data" : `${navigator.platform.startsWith("Mac") ? "⌘" : "Ctrl"} Enter`;
      wire.lastChild.textContent = wire.lastChild.title = state.mode === "mock" ? "sample data" : server.baseUrl ? new URL(server.baseUrl).host : "no address set";
    };

    const fields = new Map();
    const row = ([name, schema]) => {
      const hint = h("small", {}, required.has(name) ? `${typeOf(schema)}, required` : typeOf(schema));
      const input = control(name, schema, draft, (text) => {
        draft[name] = text;
        node.classList.remove("wrong");
        hint.textContent = required.has(name) ? `${typeOf(schema)}, required` : typeOf(schema);
        if (armed) disarm();
        preview.update(collect());
      });
      const isGroup = input.classList.contains("chips");
      const node = h("div", { className: "arg" }, h("div", { className: "label" }, isGroup ? h("span", {}, name) : h("label", { htmlFor: input.id }, name), hint), input, schema.description && h("p", {}, ...coded(schema.description)));
      fields.set(name, { node, input, hint });
      return node;
    };
    const first = properties.filter(([name]) => required.has(name) || (draft[name] ?? "") !== "");
    const rest = properties.filter((entry) => !first.includes(entry));
    const hidden = rest.length > 3 || (rest.length && first.length);
    const form = h("form", { autocomplete: "off" },
      h("h3", {}, "Arguments"),
      !properties.length && h("p", { className: "idle" }, "This tool takes no arguments."),
      ...(hidden ? [...first.map(row), h("details", { className: "more", open: !first.length && rest.length < 6 }, h("summary", {}, `${count(rest.length, "optional argument")}`), rest.map(row))] : properties.map(row)),
      h("div", { className: "go" }, go, note),
    );

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (go.disabled) return;
      const args = collect();
      const missing = [...required].filter((name) => args[name] === undefined && fields.has(name));
      for (const name of missing) {
        const { node, hint } = fields.get(name);
        hint.textContent = "Needed to run";
        node.classList.remove("wrong");
        requestAnimationFrame(() => node.classList.add("wrong"));
      }
      if (missing.length) return fields.get(missing[0]).input.focus();
      if (writes && state.mode === "live" && !armed) {
        armed = setTimeout(disarm, 5000);
        return label();
      }
      disarm();
      go.disabled = true;
      go.textContent = "Running…";
      output.replaceChildren();
      wire.className = `wire ${method(tool.method)} out`;
      flood(preview.node, 640);
      let answer;
      try {
        answer = await busy(api("/api/call", { mode: state.mode, name: tool.name, arguments: args }).then((response) => response.json()));
      } catch {
        answer = { error: "The inspector stopped. Start it again from the terminal." };
      }
      // Let the packet arrive before it comes back; a fast API would otherwise look like nothing happened.
      if (!calm.matches && (answer.ms ?? 0) < 650) await new Promise((resolve) => setTimeout(resolve, 650 - (answer.ms ?? 0)));
      wire.className = `wire ${method(tool.method)} back${answer.error || answer.result?.isError ? " bad" : ""}`;
      if (!calm.matches) await new Promise((resolve) => setTimeout(resolve, 420));
      results.set(tool.name, answer);
      output.replaceChildren(...outcome(tool, answer, true));
      go.disabled = false;
      label();
      if (output.getBoundingClientRect().top > innerHeight * 0.62) wire.scrollIntoView({ block: "start", behavior: calm.matches ? "auto" : "smooth" });
    });
    form.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) event.preventDefault(), form.requestSubmit();
    });

    label();
    if (results.has(tool.name)) output.replaceChildren(...outcome(tool, results.get(tool.name)));
    else output.replaceChildren(h("p", { className: "idle" }, "Run it to see exactly what an agent would get back."));
    refresh = label;

    const next = face(tool);
    const old = work.querySelector(".face");
    if (old) {
      // Keep the coloured band in place so it changes colour instead of blinking.
      old.className = next.className;
      old.replaceChildren(...next.childNodes);
    } else work.append(next);
    work.querySelector(".columns")?.remove();
    work.append(h("div", { className: "columns" }, h("div", {}, h("h3", {}, "Request"), preview.node, wire, output, h("details", { className: "more" }, h("summary", {}, "Input schema"), h("pre", { className: "raw" }, JSON.stringify(tool.inputSchema, null, 2))))));
    work.lastChild.prepend(form);
    // Keep the arguments beside a long result, unless they need scrolling themselves.
    form.classList.toggle("stay", form.offsetHeight < work.clientHeight);
    work.scrollTop = 0;
    for (const [name, button] of rows) button.setAttribute("aria-current", name === tool.name);
    rows.get(tool.name).scrollIntoView({ block: "nearest" });
  }

  renderList();
  return { root, open, rows: () => rows, focusFilter: () => filter.focus(), refresh: () => refresh() };
}
