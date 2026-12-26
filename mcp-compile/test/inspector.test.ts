import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import path from "node:path";
import { test } from "node:test";
import { type BuildEvent, loadBuild, recorder, saveBuild } from "../src/events.ts";
import { type BuildRequest, startInspector } from "../src/inspector/server.ts";
import { TerminalMosaic } from "../src/ui.ts";
import { runTests } from "../src/verify.ts";
import { build, fixture, quiet, tempDir } from "./helpers.ts";

const lines = async (response: Response) => (await response.text()).trim().split("\n").map((line) => JSON.parse(line));
/** The SDK resolves from this package's node_modules; the inspector only checks that the project has its own. */
const project = async () => {
  const built = await build("kitchen-sink.yaml");
  mkdirSync(path.join(built.dir, "node_modules"));
  return built;
};
const open = (inspector: { url: string }) => {
  const url = new URL(inspector.url);
  const headers = { "x-inspector-token": url.searchParams.get("token")! };
  return {
    url,
    get: (route: string) => fetch(new URL(route, url), { headers }),
    post: (route: string, body: unknown) => fetch(new URL(route, url), { method: "POST", headers, body: JSON.stringify(body) }),
  };
};

test("events: recorded in order, passed on, and survive a round trip to disk", async () => {
  const seen: BuildEvent[] = [];
  const calls: string[] = [];
  const reporter = recorder({ ...quiet, start: (label) => void calls.push(`start ${label}`), done: (detail) => void calls.push(`done ${detail}`) }, (event) => seen.push(event));
  reporter.start("Read the API");
  reporter.emit({ type: "read", title: "Shop", kind: "OpenAPI", baseUrl: "https://shop.test", endpoints: [["GET", "/items", "items", 1]] });
  reporter.done("1 endpoint");
  assert.deepEqual(calls, ["start Read the API", "done 1 endpoint"]);
  assert.deepEqual(seen.map((event) => event.type), ["step", "read", "step-done"]);
  assert.ok(reporter.events.every((event, index) => event.t >= (reporter.events[index - 1]?.t ?? 0)));

  const dir = tempDir();
  assert.deepEqual(await loadBuild(dir), [], "a server compiled without a recording still opens");
  await saveBuild(dir, reporter.events);
  assert.deepEqual(await loadBuild(dir), reporter.events);
});

test("inspector: shows a build live, then serves the finished project", async () => {
  const { dir, tool } = await project();
  const inspector = await startInspector({ port: 6420 });
  try {
    const { get, post } = open(inspector);
    inspector.publish({ type: "step", label: "Read the API", t: 1 });
    assert.deepEqual(await (await get("/api/server")).json(), { building: true });
    assert.equal((await post("/api/call", {})).status, 409);

    // A page that opens part-way through gets what it missed, then the rest as it happens.
    const watching = get("/api/events").then(lines);
    await new Promise((resolve) => setTimeout(resolve, 50));
    inspector.publish({ type: "step-done", detail: "done", t: 2 });
    await inspector.attach(dir);
    assert.deepEqual((await watching).map((event) => event.type), ["step", "caught-up", "step-done", "ready"]);

    const server = await (await get("/api/server")).json();
    assert.ok(server.tools.some((item: { name: string }) => item.name === tool("").name));
    assert.deepEqual(server.build, []);
  } finally {
    await inspector.close();
  }
});

test("inspector: a failed build ends the stream with the reason", async () => {
  const inspector = await startInspector({ port: 6440 });
  try {
    const watching = open(inspector).get("/api/events").then(lines);
    await new Promise((resolve) => setTimeout(resolve, 50));
    inspector.publish({ type: "failed", message: "No operations.", t: 1 });
    assert.equal((await watching).at(-1).message, "No operations.");
  } finally {
    await inspector.close();
  }
});

test("inspector: only the page's own files are public, and previews never hold credentials", async () => {
  const { dir, api, tools } = await project();
  const secret = "s3cret-value";
  const names = readFileSync(path.join(dir, ".env.example"), "utf8").match(/^\w+(?==$)/gm) ?? [];
  for (const name of names) process.env[name] = secret;
  const inspector = await startInspector({ dir, port: 6460 });
  try {
    const { url, get, post } = open(inspector);
    for (const file of ["style.css", "app.js", "vendor/three.module.min.js", "fonts/fredoka.woff2"]) assert.equal((await fetch(new URL(file, url))).status, 200, file);
    // Raw paths, because fetch tidies `..` away before sending.
    for (const file of ["/../server.ts", "/%2e%2e/server.ts", "/fonts/../../server.ts", "/fonts/fredoka-OFL.txt/../../server.ts", "/index.html"]) {
      const status = await new Promise((resolve, reject) => request({ host: "127.0.0.1", port: url.port, path: file }, (response) => (response.resume(), resolve(response.statusCode))).on("error", reject).end());
      assert.equal(status, 403, file);
    }
    const { tools: listed } = await (await get("/api/server")).json();
    for (const { name, example, method } of listed) {
      const text = await (await post("/api/preview", { name, arguments: example })).text();
      const preview = JSON.parse(text);
      assert.equal(preview.method, method, `${name}: ${text}`);
      assert.ok(preview.url.startsWith(api.baseUrl), preview.url);
      assert.ok(!text.includes(secret), name);
    }
    assert.ok(names.length > 0, "the fixture should need a credential");
    assert.equal((await post("/api/connect", { client: "notepad" })).status, 400);
  } finally {
    await inspector.close();
    for (const name of names) delete process.env[name];
  }
});

test("verify: reports each generated test as it finishes", async () => {
  const { dir, tools } = await build("kitchen-sink.yaml");
  const seen: { name: string; ok: boolean }[] = [];
  const result = await runTests(dir, (name, ok) => void seen.push({ name, ok }));
  assert.ok(existsSync(path.join(dir, "test")));
  assert.equal(seen.filter(({ ok }) => ok).length, result.passed);
  for (const { tool } of tools) assert.ok(seen.some(({ name }) => name.includes(tool.name)), tool.name);
});

test("terminal mosaic: fits the window, then closes up to one mark per tool", () => {
  const mosaic = new TerminalMosaic();
  assert.deepEqual(mosaic.lines(80, 0), []);
  const visible = (text: string) => text.replace(/\x1b\[[\d;]*m/g, "").length;
  mosaic.read(Array.from({ length: 1307 }, (_, index) => [["GET", "POST", "DELETE"][index % 3]!, `/x/${index}`, `tag${index % 40}`, 1]), 0);
  for (const columns of [60, 80, 200]) {
    const picture = mosaic.lines(columns, 5000);
    assert.ok(picture.length > 0 && picture.length <= 8, `${picture.length} lines at ${columns}`);
    assert.ok(picture.every((line) => visible(line) < columns), `too wide at ${columns}`);
  }
  mosaic.choose([{ name: "a", endpoint: 4 }, { name: "b", endpoint: 1200 }], 6000, false);
  assert.equal(mosaic.lines(80, 9000).map((line) => line.replace(/\x1b\[[\d;]*m/g, "")).join(), "□ □");
  mosaic.write(["b"]);
  assert.equal(mosaic.lines(80, 9000).map((line) => line.replace(/\x1b\[[\d;]*m/g, "")).join(), "□ ■");
});

test("cli: stopping a build stops the Claude it started", { skip: process.platform === "win32" }, async () => {
  const dir = tempDir();
  const pidFile = path.join(dir, "pid");
  const claude = path.join(dir, "claude");
  writeFileSync(claude, `#!/bin/sh\necho $$ > "${pidFile}"\nexec sleep 30\n`, { mode: 0o755 });
  for (const [signal, expected] of [["SIGINT", 130], ["SIGTERM", 143]] as const) {
    writeFileSync(pidFile, "");
    const cli = spawn(process.execPath, [path.resolve("src/cli.ts"), fixture("kitchen-sink.yaml"), "--no-inspect", "-o", path.join(dir, "server")], { env: { ...process.env, CLAUDE_BIN: claude }, stdio: "ignore" });
    const exited = new Promise((resolve) => cli.on("exit", (code) => resolve(code)));
    for (let tries = 0; !readFileSync(pidFile, "utf8").trim() && tries < 100; tries++) await new Promise((resolve) => setTimeout(resolve, 50));
    const pid = Number(readFileSync(pidFile, "utf8"));
    assert.ok(pid > 0, "Claude was never started");
    cli.kill(signal);
    assert.equal(await exited, expected);
    // It would sleep for 30 seconds, but init can take a moment to clear away a process that has died.
    const alive = () => {
      try {
        return process.kill(pid, 0);
      } catch {
        return false;
      }
    };
    for (let tries = 0; alive() && tries < 60; tries++) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(!alive(), `${signal} left Claude running`);
  }
});

test("inspector: the page can start builds, retry a failed one, and reopen only servers compiled here", async () => {
  const { dir } = await project();
  const asked: BuildRequest[] = [];
  const cwd = process.cwd();
  process.chdir(path.dirname(dir));
  const inspector = await startInspector({
    idle: true,
    port: 6480,
    async build(request, publish) {
      asked.push(request);
      publish({ type: "start", source: request.source, steps: [], ai: false, t: 0 });
      if (asked.length > 1) return dir;
      publish({ type: "failed", message: "No such API.", t: 1 });
      throw new Error("No such API.");
    },
  });
  try {
    const { get, post, url } = open(inspector);
    assert.equal((await (await get("/api/server")).json()).idle, true);
    const { canBuild, recent } = await (await get("/api/start")).json();
    assert.ok(canBuild && recent.some((item: { dir: string }) => item.dir === path.basename(dir)));

    assert.equal((await fetch(new URL("/api/build", url), { method: "POST", body: "{}" })).status, 403, "needs the token");
    assert.equal((await post("/api/build", { source: " " })).status, 400);
    for (const wanted of [dir, "..", "/", `../${path.basename(path.dirname(dir))}/${path.basename(dir)}`]) assert.equal((await post("/api/open", { dir: wanted })).status, 404, `opened ${wanted}`);

    assert.equal((await post("/api/build", { source: " https://shop.test/spec " })).status, 202);
    const failed = await lines(await get("/api/events"));
    assert.deepEqual(failed.map((event) => event.type), ["start", "failed", "caught-up"]);
    assert.equal((await (await get("/api/server")).json()).idle, true, "still there for another try");

    assert.equal((await post("/api/build", { source: "https://shop.test/spec", goal: "orders", readOnly: true })).status, 202);
    assert.equal((await post("/api/build", { source: "https://other.test" })).status, 409, "one at a time");
    assert.ok(!(await lines(await get("/api/events"))).some((event) => event.type === "failed"), "the last build's events are gone");
    assert.deepEqual(asked, [{ source: "https://shop.test/spec", goal: "", readOnly: false }, { source: "https://shop.test/spec", goal: "orders", readOnly: true }]);
    assert.ok((await (await get("/api/server")).json()).tools.length > 0);
    assert.equal((await post("/api/open", { dir: path.basename(dir) })).status, 200);
  } finally {
    await inspector.close();
    process.chdir(cwd);
  }
});

test("factory: every tool ends up in the truck, however many there are and whatever was recorded", async () => {
  // @ts-expect-error the page is plain JavaScript
  const { createFactory } = await import("../src/inspector/page/factory.js");
  const factory = createFactory({});
  for (const [total, kept, picks, letters] of [[1307, 30, 30, 30], [600, 500, 0, 0], [71, 29, 40, 12], [4, 4, 0, 0], [1, 1, 1, 0]] as const) {
    const label = `${kept} of ${total}, ${picks} picks`;
    const { on } = factory;
    factory.reset();
    on.feed();
    on.read(Array.from({ length: total }, (_, index) => ["GET", `/a${index % 78}/${index}`]));
    // Claude may name some that don't make the final list.
    for (let index = 0; index < picks; index++) on.pick(total - 1 - index);
    factory.settle();
    const tools = Array.from({ length: kept }, (_, index) => ({ name: `t${index}`, title: "", endpoint: total - 1 - index, spec: "" }));
    on.choose(tools);
    on.expectMail(letters > 0);
    tools.forEach((tool) => on.label(tool.name));
    for (let index = 0; index < letters; index++) on.letter(tools[index % kept]!.name, index > 0, "a request");
    on.routed();
    on.test();
    on.finish();
    factory.settle();
    factory.draw(0);
    const { state } = factory;
    assert.equal(state.phase, "done", label);
    assert.equal(state.boxes.length, kept, label);
    assert.equal(state.delivered ?? 0, letters, label);
    assert.equal(new Set(state.boxes.map((box: { home: number[] }) => box.home.join())).size, kept, `${label}: two boxes in one place`);
    assert.ok(state.boxes.every(({ home: [x, y] }: { home: [number, number] }) => Math.abs(x) + state.shelf.cell / 2 <= 3.75 && y + state.shelf.cell / 2 < 4.9), `${label}: a box sticks out`);
  }
});
