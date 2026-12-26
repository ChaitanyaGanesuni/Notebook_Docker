import { api, arrive, count, h } from "./dom.js";

const EXAMPLES = [
  ["US weather", "https://api.weather.gov/openapi.json", "No key needed"],
  ["Petstore", "https://petstore3.swagger.io/api/v3/openapi.json", "Small, good for a first try"],
  ["GitHub", "https://raw.githubusercontent.com/github/rest-api-description/main/descriptions/api.github.com/api.github.com.json", "Over a thousand endpoints"],
  ["Stripe", "https://raw.githubusercontent.com/stripe/openapi/master/openapi/spec3.json", "Payments"],
];

/** The form that starts a build. `eager` is told when someone's typing, so the factory can get excited. */
export function createStart({ onBuild, onOpen, eager }) {
  const link = h("input", { type: "text", id: "link", inputMode: "url", placeholder: "https://…", "aria-label": "Link to an API", "aria-describedby": "link-help", autocomplete: "off", autocapitalize: "off", spellcheck: false });
  const go = h("button", { type: "submit", className: "cta" }, "Build");
  const goal = h("input", { type: "text", id: "goal", placeholder: "manage issues and pull requests", autocomplete: "off" });
  const readOnly = h("input", { type: "checkbox", id: "read-only" });
  const help = h("p", { className: "help", id: "link-help" });
  const HELP = "An OpenAPI or Swagger file, a Postman collection, or a documentation page.";
  const tell = (text, bad) => (help.replaceChildren(text), help.classList.toggle("bad", Boolean(bad)));
  const recent = h("div", { className: "recent" });
  const form = h("form", { className: "start", noValidate: true },
    h("div", { className: "field" }, link, go),
    help,
    h("div", { className: "examples", role: "group", "aria-label": "Examples" }, h("span", {}, "Or try"), EXAMPLES.map(([name, url, hint]) => h("button", {
      type: "button",
      title: hint,
      onclick: () => {
        link.value = url;
        eager(true);
        form.requestSubmit();
      },
    }, name))),
    h("details", { className: "options" }, h("summary", {}, "More options"),
      h("label", { htmlFor: "goal" }, "What will you use it for?"), goal,
      h("label", { className: "check" }, readOnly, "Only tools that read, never change anything")),
    recent,
  );
  link.addEventListener("focus", () => eager(true));
  link.addEventListener("blur", () => eager(false));
  link.addEventListener("input", () => tell(HELP));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (go.disabled) return;
    if (!link.value.trim()) return tell("Paste a link first.", true), link.focus();
    go.disabled = true;
    const problem = await onBuild({ source: link.value.trim(), goal: goal.value.trim(), readOnly: readOnly.checked });
    go.disabled = false;
    if (problem) tell(problem, true);
  });
  tell(HELP);
  return {
    form,
    focus: () => link.focus({ preventScroll: true }),
    /** Put the last link back, for another try. */
    fill: (source) => (link.value = source),
    async refresh() {
      const { recent: servers = [] } = await api("/api/start").then((response) => response.json(), () => ({}));
      recent.replaceChildren(...(servers.length ? [h("h2", {}, "Built here before"), h("div", {}, servers.map((server, index) => arrive(h("button", { type: "button", title: server.dir, onclick: () => onOpen(server.dir) }, h("b", {}, server.title), h("span", {}, servers.filter((other) => other.title === server.title).length > 1 ? server.dir : count(server.tools, "tool"))), { delay: index * 60 })))] : []));
    },
  };
}
