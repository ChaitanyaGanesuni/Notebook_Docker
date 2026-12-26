import { api, breakable, busy, calm, count, h, method, seconds, shortName, stream } from "./dom.js";
import { resultView } from "./json.js";

/** Ask a question and watch which tools Claude reaches for, on a shared clock. */
export function createAsk(state) {
  const { server } = state;
  const known = new Map(server.tools.map((tool) => [tool.name, tool]));
  const requests = server.build.flatMap((event) => (event.type === "requests" ? event.requests : []));
  const examples = requests.filter(({ tool }) => known.get(tool)?.annotations?.readOnlyHint).sort((a, b) => a.request.length - b.request.length).slice(0, 6);

  const question = h("textarea", { rows: 2, id: "question", placeholder: "What would you ask an assistant that has these tools?", "aria-label": "Question" });
  const button = h("button", { type: "submit", className: "solid" }, "Ask");
  const form = h("form", { className: "prompt" }, question, h("div", { className: "row" }, h("p", {}, "Claude Code answers using only this server. Tools that change data are blocked here."), button));
  const suggestions = h("section", {}, h("h3", {}, "Try one of the requests from the routing check"), h("div", { className: "try enter" }, examples.map(({ tool, request }) => h("button", { type: "button", onclick: () => ((question.value = request), form.requestSubmit()) }, request, h("small", { className: method(known.get(tool).method) }, h("i"), shortName(tool, server.tools))))));
  const instructions = h("section", {}, h("h3", {}, "What the server tells every agent"), h("p", { className: "reply" }, server.instructions));
  const answers = h("div", { className: "answers" }, examples.length ? suggestions : server.instructions ? instructions : "");
  const root = h("main", { className: "ask" }, form, answers);

  question.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) event.preventDefault(), form.requestSubmit();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = question.value.trim();
    if (!text) return question.focus();
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = "Working…";

    const trace = h("div", { className: "trace" });
    const thinking = h("p", { className: "thinking", role: "status" }, "Claude is reading the tools");
    const run = h("section", { className: "run enter" }, h("h3", { className: "asks" }, text), trace, thinking);
    if (suggestions.isConnected || instructions.isConnected) answers.replaceChildren();
    answers.prepend(run);
    root.classList.add("asked");
    question.value = "";
    question.placeholder = "Ask something else";
    root.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });

    const calls = new Map();
    const started = performance.now();
    let end;
    const draw = () => {
      const total = Math.max(1500, end ?? performance.now() - started);
      for (const call of calls.values()) {
        const until = call.end ?? total;
        call.bar.style.left = `${(call.start / total) * 100}%`;
        call.bar.style.width = `${(Math.max(0, until - call.start) / total) * 100}%`;
        call.ms.textContent = seconds(until - call.start);
      }
      if (end === undefined) requestAnimationFrame(draw);
    };
    draw();

    const show = (item) => {
      if (item.type === "tool") {
        const bar = h("i");
        const ms = h("span", { className: "ms" });
        const body = h("div", { className: "body" }, "Waiting for the API");
        const tool = known.get(item.name);
        const node = h("details", { className: `call live ${method(tool?.method)}` }, h("summary", {}, h("span", { className: "who" }, h("i"), h("span", { className: "what" }, h("b", {}, ...breakable(shortName(item.name, server.tools))), h("span", {}, JSON.stringify(item.input)))), h("span", { className: "lane" }, bar), ms), body);
        trace.append(node);
        calls.set(item.id, { node, bar, ms, body, start: item.at });
        thinking.textContent = `Calling ${shortName(item.name, server.tools)}`;
      } else if (item.type === "result") {
        const call = calls.get(item.id);
        if (!call) return;
        call.end = item.at;
        call.node.classList.remove("live");
        call.node.classList.toggle("bad", Boolean(item.isError));
        call.node.open = Boolean(item.isError);
        call.body.replaceChildren(resultView(item.text, item.isError));
        const open = [...calls.values()].filter((other) => other.end === undefined).length;
        thinking.textContent = open ? `Waiting for ${count(open, "more call")}` : "Claude is reading what came back";
      } else if (item.type === "answer") {
        const words = item.text.split(/(\s+)/);
        const step = Math.min(22, 1400 / words.length);
        const reply = h("div", { className: "reply" });
        words.forEach((word, index) => {
          if (!word.trim()) return reply.append(word);
          const span = h("span", {}, word);
          span.style.animationDelay = `${index * step}ms`;
          reply.append(span);
        });
        run.append(reply);
        setTimeout(() => reply.replaceChildren(item.text), calm.matches ? 0 : words.length * step + 500);
        thinking.textContent = `${count(calls.size, "tool call")}, ${seconds(item.at)}`;
        thinking.classList.add("soft");
      } else if (item.type === "error") {
        thinking.remove();
        run.append(h("pre", { className: "raw bad" }, item.text));
      }
      end = ["answer", "error"].includes(item.type) ? item.at : undefined;
      if (end !== undefined) draw();
    };

    try {
      await busy(api("/api/ask", { mode: state.mode, question: text }).then((response) => stream(response, show)));
    } catch {
      show({ type: "error", at: performance.now() - started, text: "The inspector stopped. Start it again from the terminal." });
    }
    end ??= performance.now() - started;
    button.disabled = false;
    button.textContent = "Ask";
  });

  return { root, focus: () => question.focus({ preventScroll: true }) };
}
