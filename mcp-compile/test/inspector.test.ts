import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import path from "node:path";
import { test } from "node:test";
import { type BuildEvent, loadBuild, recorder, saveBuild } from "../src/events.ts";
import { startInspector } from "../src/inspector/server.ts";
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
    for (const file of ["style.css", "app.js", "fonts/archivo.woff2"]) assert.equal((await fetch(new URL(file, url))).status, 200, file);
    // Raw paths, because fetch tidies `..` away before sending.
    for (const file of ["/../server.ts", "/%2e%2e/server.ts", "/fonts/../../server.ts", "/fonts/Archivo-OFL.txt/../../server.ts", "/index.html"]) {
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

test("page map: every chosen tile is drawn, whether or not Claude's picks were recorded", async () => {
  // Just enough browser for the canvas code to run and be measured.
  const drawn: number[][] = [];
  const context = new Proxy({} as Record<string, unknown>, {
    get: (target, name) => (name === "fillRect" ? (...box: number[]) => drawn.push(box) : name === "measureText" ? () => ({ width: 40 }) : (target[name as string] ?? (() => {}))),
    set: (target, name, value) => ((target[name as string] = value), true),
  });
  const element = () => ({ style: { setProperty() {} }, append() {}, remove() {}, getContext: () => context });
  let frame: ((now: number) => void) | undefined;
  const fakes = {
    document: { createElement: element, body: element(), documentElement: element(), getElementById: () => null, fonts: { load: async () => {} } },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    getComputedStyle: () => ({ color: "red" }),
    requestAnimationFrame: (next: (now: number) => void) => ((frame = next), 1),
    location: { search: "" },
    devicePixelRatio: 1,
  };
  const before = Object.fromEntries(Object.keys(fakes).map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]));
  for (const [name, value] of Object.entries(fakes)) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  try {
    // @ts-expect-error the page is plain JavaScript
    const { Mosaic } = await import("../src/inspector/page/mosaic.js");
    const endpoints = Array.from({ length: 600 }, (_, index) => ["GET", `/a${index % 78}/${index}`, `a${index % 78}`, 1]);
    for (const picked of [false, true]) {
      const mosaic = new Mosaic(element(), endpoints);
      const chosen = endpoints.map((_, index) => index).slice(0, 500);
      mosaic.resize(1440, 600, 58);
      mosaic.appear(true);
      if (picked) chosen.forEach((index) => mosaic.pick(index));
      mosaic.sort(chosen, true);
      mosaic.settle(true);
      drawn.length = 0;
      frame!(performance.now());
      const visible = drawn.filter(([, , width, height]) => width! > 1 && height! > 20);
      assert.equal(visible.length, 500, picked ? "with picks" : "without picks");
      assert.ok(chosen.every((index) => mosaic.rect(index).x >= 0 && mosaic.rect(index).x + mosaic.rect(index).w <= 1440), "all inside the page");
    }
  } finally {
    for (const [name, descriptor] of Object.entries(before)) descriptor ? Object.defineProperty(globalThis, name, descriptor) : delete (globalThis as Record<string, unknown>)[name];
  }
});
