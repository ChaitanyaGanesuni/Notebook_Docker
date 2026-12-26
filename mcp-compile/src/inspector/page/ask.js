import { api, breakable, busy, calm, count, EASE, flood, h, method, rise, seconds, shortName, stream, travel } from "./dom.js";
import { parseResult, resultView } from "./json.js";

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

/** The short, readable values in a result, with their names. */
function glimpses(text) {
  const found = [];
  const walk = (key, value) => {
    if (found.length >= 160 || String(key).startsWith("@")) return;
    if (value && typeof value === "object") for (const [name, item] of Object.entries(value)) walk(Array.isArray(value) ? key : name, item);
    else if (value !== null && String(value).length > 1 && String(value).length < 34 && !/^https?:/.test(value)) found.push([String(key), String(value)]);
  };
  walk("", parseResult(text)?.value);
  return [...new Map(found.map((pair) => [pair.join(), pair])).values()];
}

/** Ask a question and watch it happen: tools light up as Claude calls them, and what they return flows into the answer. */
export function createAsk(state) {
  const { server } = state;
  const known = new Map(server.tools.map((tool) => [tool.name, tool]));
  const short = (name) => shortName(name, server.tools);
  const requests = server.build.flatMap((event) => (event.type === "requests" ? event.requests : []));
  const examples = requests.filter(({ tool }) => known.get(tool)?.annotations?.readOnlyHint).sort((a, b) => a.request.length - b.request.length).slice(0, 6);

  const question = h("textarea", { rows: 1, id: "question", placeholder: "What would you ask an assistant that has these tools?", "aria-label": "Question" });
  const button = h("button", { type: "submit", className: "solid" }, "Ask");
  const form = h("form", { className: "prompt" }, question, h("div", { className: "row" }, h("p", {}, "Claude Code answers using only this server. Tools that change data are blocked here."), button));

  const tiles = new Map(server.tools.map((tool, index) => {
    const tile = h("button", { type: "button", className: `tile ${method(tool.method)}${tool.annotations?.readOnlyHint ? "" : " blocked"}`, title: `${tool.name}\n${tool.method} ${tool.path}`, onclick: () => state.openTool(tool.name) }, h("span", {}, ...breakable(short(tool.name))), h("small"));
    tile.style.setProperty("--at", `${((index * 37) % 11) * 90}ms`);
    return [tool.name, tile];
  }));
  const board = h("aside", { className: `board${server.tools.length > 48 ? " dense" : ""}`, "aria-label": "Tools" }, h("h3", {}, `${count(server.tools.length, "tool")} to work with`), h("div", {}, [...tiles.values()]));

  const hint = (name, on) => tiles.get(name)?.classList.toggle("hint", on);
  const suggestions = h("section", { className: "start" }, h("h3", {}, "Try one of the requests from the routing check"), h("div", { className: "try enter" }, examples.map(({ tool, request }) => h("button", {
    type: "button",
    className: method(known.get(tool).method),
    onmouseenter: () => hint(tool, true),
    onmouseleave: () => hint(tool, false),
    onclick: () => (hint(tool, false), (question.value = request), form.requestSubmit()),
  }, request))));
  const instructions = h("section", { className: "start" }, h("h3", {}, "What the server tells every agent"), h("p", {}, server.instructions));
  const runs = h("div", { className: "runs" }, examples.length ? suggestions : server.instructions ? instructions : "");
  const wires = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  wires.setAttribute("class", "wires");
  wires.setAttribute("aria-hidden", "true");
  const desk = h("div", { className: "desk" }, board, runs, wires);
  const root = h("main", { className: "ask" }, form, desk);

  question.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) event.preventDefault(), form.requestSubmit();
  });

  let route = () => {};
  root.addEventListener("scroll", () => route(), { passive: true });
  new ResizeObserver(() => route()).observe(desk);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = question.value.trim();
    if (!text) return question.focus();
    if (button.disabled) return;
    button.disabled = true;
    button.textContent = "Working…";
    question.readOnly = true;
    question.blur();

    // The question stays in the band above; it's written out here once a newer one replaces it.
    const lead = h("p", { className: "lead status", role: "status" });
    const facts = h("dl", { className: "facts" });
    const more = h("div", { className: "more-text" });
    const intake = h("div", { className: "intake", "aria-hidden": "true" });
    const trace = h("div", { className: "trace" });
    const summary = h("p", { className: "soft" });
    const passing = h("dl", { className: "facts passing", "aria-hidden": "true" });
    const reply = h("div", { className: "reply" }, lead, passing, facts, more);
    const run = h("section", { className: "run now" }, h("h3", { className: "asks" }, text), h("div", { className: "answer" }, intake, reply), trace, summary);
    runs.querySelector(".start")?.remove();
    runs.querySelector(".now")?.classList.remove("now");
    runs.prepend(run);
    wires.replaceChildren();
    for (const tile of tiles.values()) {
      tile.classList.remove("live", "used", "bad", "hint");
      tile.lastChild.textContent = "";
    }
    root.classList.add("asked");
    board.classList.add("scanning");
    root.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });

    const status = (words) => {
      if (lead.textContent !== words) rise(lead, words, { step: 24, ms: 420 });
    };
    status("Claude is reading the tools");

    /** While Claude reads, let what it's reading go by. These are real values from the results. */
    const seen = [];
    let turn = 0;
    const flick = setInterval(() => {
      const open = [...calls.values()].some((call) => call.end === undefined);
      const reading = !calm.matches && !said && !open && seen.length > 5 && end === undefined;
      intake.classList.toggle("reading", reading);
      if (!reading) return void (passing.children.length && passing.replaceChildren());
      const cell = passing.children.length < 6 ? h("div", {}, h("dt"), h("dd")) : passing.children[(turn * 5) % 6];
      const [key, value] = seen[(turn++ * 7) % seen.length];
      cell.firstChild.textContent = key;
      cell.lastChild.textContent = value;
      if (!cell.isConnected) passing.append(cell);
      cell.lastChild.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0)" }], { duration: 240, easing: EASE });
    }, 95);

    const calls = new Map();
    const started = performance.now();
    let end;
    let said = "";
    let shown = 0;
    let final = false;

    /** Lines follow the tiles and the answer around as the page moves. */
    route = () => {
      const outer = desk.getBoundingClientRect();
      for (const { wire, tile, slot, lane } of calls.values()) {
        const [from, to] = [tile.getBoundingClientRect(), slot.getBoundingClientRect()];
        const [x1, y1] = [from.right - outer.left, from.top - outer.top + from.height / 2];
        const [x2, y2] = [to.left - outer.left, to.top - outer.top + to.height / 2];
        // Run along the gap above the tile, then down the channel between board and answer.
        const edge = board.getBoundingClientRect().right - outer.left;
        const bend = edge + 12 + lane;
        const gutter = y1 + from.height / 2 + 3;
        const path = Math.abs(edge - x1) < 4 ? `M${x1} ${y1} H${bend} V${y2} H${x2}` : `M${x1 - 14} ${y1 + from.height / 2} V${gutter} H${bend} V${y2} H${x2}`;
        if (wire.getAttribute("d") !== path) wire.setAttribute("d", path);
      }
    };

    const fill = (list, wanted, make) => {
      while (list.children.length > wanted.length) list.lastChild.remove();
      wanted.forEach((value, index) => {
        let node = list.children[index];
        if (!node) {
          node = make();
          list.append(node);
          if (!calm.matches) node.animate([{ opacity: 0, translate: "0 16px" }, { opacity: 1, translate: "0 0" }], { duration: 480, easing: EASE });
        }
        const parts = [value].flat();
        (parts.length > 1 ? [...node.children] : [node]).forEach((part, at) => part.textContent !== parts[at] && (part.textContent = parts[at]));
      });
    };
    const render = () => {
      const answer = layOut(said.slice(0, shown));
      lead.classList.remove("status");
      lead.classList.toggle("long", answer.lead.length > 170);
      if (lead.textContent !== answer.lead) lead.textContent = answer.lead;
      fill(facts, answer.facts, () => h("div", {}, h("dt"), h("dd")));
      fill(more, answer.more, () => h("p"));
    };

    const draw = () => {
      // From the first call to the last result, so the bars show what ran side by side.
      const running = [...calls.values()].filter((call) => call.start !== undefined);
      const clock = performance.now() - started;
      const first = Math.min(...running.map((call) => call.start));
      const range = Math.max(400, ...running.map((call) => (call.end ?? clock) - first));
      for (const call of running) {
        const took = Math.max(0, (call.end ?? clock) - call.start);
        call.bar.style.left = `${((call.start - first) / range) * 100}%`;
        call.bar.style.width = `${(took / range) * 100}%`;
        call.ms.textContent = seconds(took);
      }
      // Reveal the answer evenly, however unevenly it arrives.
      if (shown < said.length) {
        shown = calm.matches ? said.length : Math.min(said.length, shown + Math.ceil((said.length - shown) / 14));
        render();
      }
      reply.classList.toggle("typing", shown > 0 && !(final && shown >= said.length));
      route();
      if (end === undefined || shown < said.length) requestAnimationFrame(draw);
    };
    draw();

    const begin = (item) => {
      const tool = known.get(item.name);
      const colour = method(tool?.method);
      const tile = tiles.get(item.name) ?? board;
      const bar = h("i");
      const ms = h("span", { className: "ms" });
      const input = h("span", {}, "\u00a0");
      const body = h("div", { className: "body" }, "Waiting for the API");
      const node = h("details", { className: `call live ${colour}` }, h("summary", {}, h("span", { className: "who" }, h("i"), h("span", { className: "what" }, h("b", {}, ...breakable(short(item.name))), input)), h("span", { className: "lane" }, bar), ms), body);
      const slot = h("i", { className: colour });
      const wire = document.createElementNS("http://www.w3.org/2000/svg", "path");
      wire.setAttribute("class", `${colour} live`);
      const call = { node, bar, ms, body, input, tile, slot, wire, colour, lane: (calls.size % 6) * 6 };
      calls.set(item.id, call);
      trace.append(node);
      intake.append(slot);
      wires.append(wire);
      if (tile !== board) {
        tile.classList.remove("used");
        tile.classList.add("live");
      }
      const light = (on) => () => wires.classList.toggle("dim", on) || wire.classList.toggle("lit", on);
      node.addEventListener("mouseenter", light(true));
      node.addEventListener("mouseleave", light(false));
      route();
      return call;
    };

    const show = (item) => {
      if (item.type === "calling" || item.type === "tool") {
        board.classList.remove("scanning");
        // Whatever Claude said before a call was thinking aloud, not the answer.
        if (said) [said, shown] = ["", 0], facts.replaceChildren(), more.replaceChildren(), lead.classList.add("status");
        const call = calls.get(item.id) ?? begin(item);
        if (item.type === "tool") {
          call.start = item.at;
          call.input.textContent = Object.entries(item.input ?? {}).map(([key, value]) => `${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`).join(", ") || "no arguments";
        }
        const open = [...calls.values()].filter((other) => other.end === undefined);
        status(open.length > 1 ? `Calling ${open.length} tools at once` : `Calling ${short(item.name)}`);
      } else if (item.type === "result") {
        const call = calls.get(item.id);
        if (!call) return;
        call.end = item.at;
        call.node.classList.remove("live");
        call.node.classList.toggle("bad", Boolean(item.isError));
        call.node.open = Boolean(item.isError);
        call.body.replaceChildren(resultView(item.text, item.isError));
        if (!item.isError) seen.push(...glimpses(item.text));
        const mine = [...calls.values()].filter((other) => other.tile === call.tile);
        call.tile.classList.toggle("bad", Boolean(item.isError));
        if (call.tile !== board && mine.every((other) => other.end !== undefined)) {
          call.tile.classList.replace("live", "used");
          call.tile.lastChild.textContent = mine.length > 1 ? `×${mine.length}` : seconds(call.end - (call.start ?? call.end));
        }
        const land = () => {
          call.slot.classList.add(item.isError ? "bad" : "full");
          call.wire.classList.remove("live");
          call.wire.classList.add(item.isError ? "bad" : "full");
        };
        if (item.isError || !call.wire.getAttribute("d") || getComputedStyle(wires).display === "none") land();
        else void travel(desk, call.colour, call.wire.getAttribute("d"), 640).then(land);
        if (!said && [...calls.values()].every((other) => other.end !== undefined)) status("Claude is reading what came back");
      } else if (item.type === "text") {
        board.classList.remove("scanning");
        said += item.text;
        passing.replaceChildren();
      } else if (item.type === "answer") {
        if (!item.text.startsWith(said.slice(0, shown))) shown = 0;
        said = item.text || "Claude had nothing to add.";
        final = true;
        const failed = [...calls.values()].filter((call) => call.node.classList.contains("bad")).length;
        summary.textContent = `${calls.size ? count(calls.size, "tool call") : "No tool calls"}${failed ? `, ${failed} failed` : ""}, ${seconds(item.at)}`;
        for (const tile of new Set([...calls.values()].map((call) => call.tile))) if (tile !== board) flood(tile, 900);
      } else if (item.type === "error") {
        board.classList.remove("scanning");
        for (const call of calls.values()) call.tile.classList.remove("live"), call.node.classList.remove("live");
        lead.classList.remove("status");
        lead.textContent = "That didn't work";
        more.replaceChildren(h("pre", { className: "raw bad" }, item.text));
      }
      if (["answer", "error"].includes(item.type)) end = item.at;
    };

    try {
      await busy(api("/api/ask", { mode: state.mode, question: text }).then((response) => stream(response, show)));
    } catch {
      show({ type: "error", at: performance.now() - started, text: "The inspector stopped. Start it again from the terminal." });
    }
    end ??= performance.now() - started;
    clearInterval(flick);
    passing.remove();
    intake.classList.remove("reading");
    board.classList.remove("scanning");
    button.disabled = false;
    button.textContent = "Ask";
    question.readOnly = false;
  });
  // The last question stays readable in the band; clicking into it starts a new one.
  question.addEventListener("focus", () => root.classList.contains("asked") && question.select());

  return { root, focus: () => !root.classList.contains("asked") && question.focus({ preventScroll: true }) };
}
