import { api, arrive, breakable, busy, calm, count, crate, h, say, seconds, shortName, stream } from "./dom.js";
import { parseResult, resultView } from "./json.js";
import { createTown } from "./town.js";

/** Split an answer into its opening line, its "- Label: value" lines, and the rest. Anything else stays ordinary text. */
function layOut(text) {
  const lines = text.replace(/\*\*|`/g, "").split("\n").map((line) => line.trim()).filter(Boolean);
  const answer = { lead: "", facts: [], more: [] };
  for (const line of lines) {
    const [, item] = /^[-•*]\s+(.*)$/.exec(line) ?? [];
    const [, label, value] = /^(.{1,70}?):(?:\s+(.*))?$/.exec(item ?? "") ?? [];
    if (label) answer.facts.push([label, value ?? ""]);
    else if (!answer.lead) answer.lead = item ?? line;
    else answer.more.push(item ?? line);
  }
  return answer;
}

/** What came back, in a word or two: how many of the main thing there were. */
function amount(text) {
  const value = parseResult(text)?.value;
  const lists = Array.isArray(value) ? [["results", value]] : Object.entries(value ?? {}).filter(([key, item]) => Array.isArray(item) && !key.startsWith("@"));
  const [name, items] = lists.sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  return items && name.length < 16 ? `${items.length.toLocaleString()} ${name.replaceAll("_", " ")}` : "Got it";
}
const args = (input) => Object.entries(input ?? {}).map(([key, value]) => [key, typeof value === "string" ? value : JSON.stringify(value)]);

/** Ask a question and watch Claude work: every tool call is a van that drives to the API and back. */
export function createAsk(state, world) {
  const { server } = state;
  const town = createTown();
  const known = new Map(server.tools.map((tool) => [tool.name, tool]));
  const short = (name) => shortName(name, server.tools);
  const requests = server.build.flatMap((event) => (event.type === "requests" ? event.requests : []));
  const examples = requests.filter(({ tool }) => known.get(tool)?.annotations?.readOnlyHint).sort((a, b) => a.request.length - b.request.length).slice(0, 4);

  const question = h("textarea", { rows: 1, id: "question", placeholder: "Ask a question", "aria-label": "Question" });
  const button = h("button", { type: "submit", className: "cta" }, "Ask");
  const form = h("form", { className: "prompt" }, question, button);
  const hint = h("p", { className: "hint" }, "Claude Code answers with these tools only. Tools that change data are blocked here.");
  const welcome = h("div", { className: "welcome" },
    h("h1", {}, "Ask Claude"),
    h("p", { className: "under" }, `It has ${count(server.tools.length, "tool")} for the ${server.title}.`),
    examples.length ? h("div", { className: "tries", role: "group", "aria-label": "Examples" }, examples.map(({ tool, request }) => h("button", { type: "button", onclick: () => ((question.value = request), form.requestSubmit()) }, crate(known.get(tool).path), request))) : "");
  const log = h("div", { className: "log" }, welcome);
  const chat = h("section", { className: "chat", "aria-label": "Conversation" }, log, form, hint);
  const badges = [0, 1, 2, 3, 4].map(() => h("div", { className: "badge call pin" }, h("i"), h("span", {}, h("b"), h("small"))));
  const scene = h("div", { className: "scene" }, h("div", { className: "pins", "aria-hidden": "true" }, badges));
  const root = h("main", { className: "ask" }, scene, chat);

  const grow = () => {
    question.style.height = "auto";
    question.style.height = `${Math.min(150, question.scrollHeight)}px`;
  };
  question.addEventListener("input", grow);
  question.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) event.preventDefault(), form.requestSubmit();
  });

  /** One badge per door, for the last call made there. */
  let doors = [];
  town.after = () => {
    badges.forEach((node, lane) => {
      const door = doors[lane];
      if (!door) return world.pin(node, 0, 0, 0, 0);
      door.shown = calm.matches ? 1 : Math.min(1, (door.shown ?? 0) + (1.06 - (door.shown ?? 0)) * 0.2);
      node.classList.toggle("ok", door.state === "ok");
      node.classList.toggle("bad", door.state === "bad");
      const [name, detail] = node.lastChild.children;
      say(name, door.name);
      say(detail, door.detail);
      world.pin(node, ...town.spot(lane), door.shown, 0.5, 1);
    });
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = question.value.trim();
    if (!text) return question.focus();
    if (button.disabled) return;
    button.disabled = true;
    question.value = "";
    grow();

    const status = h("p", { className: "status", role: "status" });
    const lead = h("p", { className: "lead" });
    const facts = h("dl");
    const more = h("div", { className: "more-text" });
    const list = h("div", { className: "calls" });
    const total = h("summary");
    const trace = h("details", { className: "trace", hidden: true }, total, list);
    const reply = h("div", { className: "reply" }, status, lead, facts, more);
    const turn = h("article", { className: "turn" }, h("p", { className: "bubble" }, text), reply, trace);
    welcome.remove();
    log.querySelector(".turn.now")?.classList.remove("now");
    turn.classList.add("now");
    log.append(turn);
    arrive(turn.firstChild, { from: "translateY(30px) scale(.8)" });
    arrive(reply, { delay: 260 });
    /** Follow the newest words until the reader scrolls. */
    let follow = true;
    log.onwheel = log.ontouchmove = () => (follow = false);
    const down = () => {
      if (!follow) return;
      // Keep the start of the answer in view when it's longer than the space for it.
      const start = log.scrollTop + reply.getBoundingClientRect().top - log.getBoundingClientRect().top - 10;
      log.scrollTop = Math.min(log.scrollHeight, start);
    };
    down();

    const tell = (words) => say(status, words);
    tell("Claude is reading the tools");
    town.reset();
    town.think(true);
    doors = [];
    world.refresh();

    const calls = new Map();
    const started = performance.now();
    let [said, shown, final, end] = ["", 0, false, undefined];

    const fill = (parent, wanted, make) => {
      while (parent.children.length > wanted.length) parent.lastChild.remove();
      wanted.forEach((value, index) => {
        const node = parent.children[index] ?? parent.appendChild(arrive(make(), { from: "translateY(14px)" }));
        const parts = [value].flat();
        (parts.length > 1 ? [...node.children] : [node]).forEach((part, at) => say(part, parts[at]));
      });
    };
    /** Reveal the answer evenly, however unevenly it arrives. */
    const type = () => {
      if (shown < said.length) {
        shown = calm.matches ? said.length : Math.min(said.length, shown + Math.ceil((said.length - shown) / 16));
        const answer = layOut(said.slice(0, shown));
        status.hidden = true;
        lead.classList.toggle("long", answer.lead.length > 170);
        say(lead, answer.lead);
        fill(facts, answer.facts, () => h("div", {}, h("dt"), h("dd")));
        fill(more, answer.more, () => h("p"));
        down();
      }
      if (end === undefined || shown < said.length) requestAnimationFrame(type);
    };
    type();

    const begin = (item) => {
      const tool = known.get(item.name);
      const input = h("small");
      const ms = h("span", { className: "ms" });
      const body = h("div", { className: "body" }, "Waiting for the API");
      const node = h("details", { className: "one" }, h("summary", {}, crate(tool?.path), h("span", {}, h("b", {}, ...breakable(short(item.name))), input), ms), body);
      const lane = town.call(item.id, item.name, tool?.path);
      const call = { node, ms, body, input, lane, title: tool?.title || short(item.name) };
      calls.set(item.id, call);
      list.append(node);
      const before = doors[lane]?.tool === item.name ? doors[lane].calls : 0;
      doors[lane] = { tool: item.name, name: call.title, detail: "", state: "", calls: before + 1, shown: before ? doors[lane].shown : 0 };
      return call;
    };

    const show = (item) => {
      if (item.type === "calling" || item.type === "tool") {
        town.think(false);
        // Whatever Claude said before a call was thinking aloud, not the answer.
        if (said) [said, shown] = ["", 0], say(lead, ""), facts.replaceChildren(), more.replaceChildren(), (status.hidden = false);
        const call = calls.get(item.id) ?? begin(item);
        if (item.type === "tool") {
          call.start = item.at;
          const given = args(item.input);
          call.input.textContent = given.map(([key, value]) => `${key}: ${value}`).join(", ") || "no arguments";
          const door = doors[call.lane];
          door.detail = door.calls > 1 ? `${door.calls} calls` : given.map(([, value]) => value).join(", ").slice(0, 34);
        }
        const open = [...calls.values()].filter((other) => other.end === undefined);
        tell(open.length > 1 ? `Making ${open.length} calls at once` : `Calling ${call.title}`);
        trace.hidden = false;
        total.textContent = count(calls.size, "call");
      } else if (item.type === "result") {
        const call = calls.get(item.id);
        if (!call) return;
        call.end = item.at;
        const took = seconds(call.end - (call.start ?? call.end));
        call.ms.textContent = took;
        call.node.classList.toggle("bad", Boolean(item.isError));
        call.body.replaceChildren(resultView(item.text, item.isError));
        town.result(item.id, !item.isError);
        const door = doors[call.lane];
        const mine = [...calls.values()].filter((other) => other.lane === call.lane);
        if (mine.every((other) => other.end !== undefined)) {
          door.state = item.isError ? "bad" : "ok";
          door.detail = `${item.isError ? "Failed" : door.calls > 1 ? `${door.calls} calls` : amount(item.text)}, ${took}`;
        }
        if (!said && [...calls.values()].every((other) => other.end !== undefined)) tell("Claude is reading what came back"), town.think(true);
      } else if (item.type === "text") {
        said += item.text;
      } else if (item.type === "answer") {
        if (!item.text.startsWith(said.slice(0, shown))) shown = 0;
        said = item.text || "Claude had nothing to add.";
        final = true;
        const failed = [...calls.values()].filter((call) => call.node.classList.contains("bad")).length;
        total.textContent = `${count(calls.size, "call")}${failed ? `, ${failed} failed` : ""}, answered in ${seconds(item.at)}`;
        town.done(true);
      } else if (item.type === "error") {
        status.hidden = true;
        lead.textContent = "That didn't work";
        more.replaceChildren(h("pre", { className: "raw bad" }, item.text));
        for (const [id, call] of calls) if (call.end === undefined) town.result(id, false);
        town.done(false);
      }
      if (["answer", "error"].includes(item.type)) end = item.at;
      reply.classList.toggle("busy", end === undefined);
      world.refresh();
      down();
    };
    reply.classList.add("busy");

    try {
      await busy(api("/api/ask", { mode: state.mode, question: text }).then((response) => stream(response, show)));
      if (end === undefined) throw new Error("no answer");
    } catch {
      if (!final) show({ type: "error", at: performance.now() - started, text: "The inspector stopped. Start it again from the terminal." });
    }
    button.disabled = false;
  });

  return { root, show: () => world.show(town, scene), focus: () => matchMedia("(pointer: fine)").matches && question.focus({ preventScroll: true }) };
}
