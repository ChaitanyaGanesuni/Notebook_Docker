import { $, api, CHECK, copy, crate, h, icon, toast } from "./dom.js";

export function createPalette(state, actions) {
  const dialog = $("palette");
  dialog.replaceChildren();
  const input = h("input", { type: "text", placeholder: "Go to a tool, or do something", "aria-label": "Search", role: "combobox", "aria-controls": "palette-list", "aria-expanded": "true", autocomplete: "off", spellcheck: false });
  const list = h("ul", { id: "palette-list", role: "listbox" });
  dialog.append(input, list);
  const entries = [
    ...actions().map(({ label, hint, run }) => ({ label, hint, run, text: label })),
    ...state.server.tools.map((tool) => ({ label: tool.title || tool.name, hint: tool.name, path: tool.path, run: () => state.openTool(tool.name), text: `${tool.title} ${tool.name} ${tool.method} ${tool.path}` })),
  ];
  let shown = [];
  let at = 0;

  const select = (index) => {
    at = Math.max(0, Math.min(shown.length - 1, index));
    [...list.children].forEach((node, position) => node.setAttribute("aria-selected", position === at));
    list.children[at]?.scrollIntoView({ block: "nearest" });
  };
  const choose = (entry) => {
    dialog.close();
    entry?.run();
  };
  const render = () => {
    const wanted = input.value.toLowerCase().split(/[\s_]+/).filter(Boolean);
    shown = entries.filter((entry) => wanted.every((word) => entry.text.toLowerCase().includes(word))).slice(0, 60);
    list.replaceChildren(...(shown.length ? shown.map((entry, index) => h("li", { role: "option", onclick: () => choose(entry), onpointermove: () => at !== index && select(index) }, entry.path ? crate(entry.path) : h("i", { className: "crate do", "aria-hidden": "true" }), h("b", {}, entry.label), entry.hint && h("span", {}, entry.hint))) : [h("li", { className: "none" }, "Nothing matches that.")]));
    select(0);
  };
  input.addEventListener("input", render);
  input.addEventListener("keydown", (event) => {
    if (event.key === "ArrowDown") event.preventDefault(), select(at + 1);
    else if (event.key === "ArrowUp") event.preventDefault(), select(at - 1);
    else if (event.key === "Enter") event.preventDefault(), choose(shown[at]);
  });
  dialog.onclick = (event) => event.target === dialog && dialog.close();
  return () => {
    if (dialog.open) return dialog.close();
    input.value = "";
    render();
    dialog.showModal();
    input.focus();
  };
}

const CLIENTS = { "claude-desktop": ["Claude Desktop", "Quit and reopen it afterwards"], cursor: ["Cursor", "Picks it up on its own"], "claude-code": ["Claude Code", "Ready in new sessions"] };

export function createConnect(state) {
  const dialog = $("connect");
  dialog.replaceChildren();
  const done = () => h("span", { className: "done" }, icon(CHECK), "Added");
  const rows = Object.entries(CLIENTS).map(([client, [name, hint]]) => {
    const small = h("small", {}, hint);
    const button = h("button", {
      type: "button",
      className: "small-cta",
      onclick: async () => {
        button.disabled = true;
        const answer = await api("/api/connect", { client }).then((response) => response.json(), () => ({ error: "The inspector stopped. Start it again from the terminal." }));
        if (answer.error) {
          small.textContent = answer.error;
          button.disabled = false;
        } else {
          button.replaceWith(done());
          toast(`${name} is connected. ${hint}.`);
        }
      },
    }, "Add");
    return h("div", { className: "client" }, h("div", {}, h("b", {}, name), small), state.server.connected[client] ? done() : button);
  });
  const config = JSON.stringify(state.server.config, null, 2);
  dialog.append(
    h("h2", { id: "connect-title" }, "Use it for real"),
    h("p", {}, "Adds this server to an app's MCP settings on this computer. A backup of the old settings is kept."),
    ...rows,
    h("details", {}, h("summary", {}, "Any other MCP client"), h("pre", { className: "raw" }, config), h("button", { type: "button", className: "link", onclick: () => copy(config, "Copied the config") }, "Copy the config")),
  );
  dialog.onclick = (event) => event.target === dialog && dialog.close();
  return () => dialog.showModal();
}
