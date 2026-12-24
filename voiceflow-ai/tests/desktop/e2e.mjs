#!/usr/bin/env node
/* Runs the real app from first start to a dictation in another program: a real (virtual) microphone,
   the real global shortcut, a real speech model and the real clipboard. Linux only.

     scripts/virtual-desktop.sh node tests/desktop/e2e.mjs

   It needs a release build, tauri-driver, WebKitWebDriver, xdotool, xclip, mousepad and scrot (for pictures), and:
     VF_MODEL   a downloaded speech model, such as ggml-base.bin
     VF_SPEECH  a WAV file with English speech, and VF_WORDS, words that are in it, separated by commas
     VF_LLM     optional: the address of a local OpenAI-compatible server, such as http://127.0.0.1:8099/v1
     VF_SHOTS   optional: a folder for pictures of the whole desktop */
import { execFileSync, spawn } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, resolve } from "node:path";

const { VF_MODEL, VF_SPEECH, VF_LLM, VF_SHOTS } = process.env;
const WORDS = (process.env.VF_WORDS ?? "").split(",").filter(Boolean);
if (!VF_MODEL || !VF_SPEECH || !WORDS.length) throw new Error("Set VF_MODEL, VF_SPEECH and VF_WORDS. See the top of this file.");
const APP = resolve(process.env.VF_APP ?? "target/release/voiceflow-ai");
const PORT = 4466;
const data = mkdtempSync(join(tmpdir(), "voiceflow-e2e-"));
mkdirSync(join(data, "models"));
cpSync(VF_MODEL, join(data, "models", basename(VF_MODEL)));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const x = (...a) => execFileSync("xdotool", a, { encoding: "utf8" }).trim();
const key = (...k) => x("key", "--clearmodifiers", ...k);
const clipboard = () => execFileSync("timeout", ["3", "xclip", "-selection", "clipboard", "-o"], { encoding: "utf8" });
const setClipboard = (text) => execFileSync("xclip", ["-selection", "clipboard", "-i"], { input: text, stdio: ["pipe", "ignore", "ignore"] });
const play = (file, ...more) => new Promise((done) => spawn("paplay", ["--device=vf_mic", ...more, file]).on("exit", done));
const shot = (name) => VF_SHOTS && execFileSync("scrot", ["-o", join(VF_SHOTS, `${name}.png`)]);
async function until(what, f, ms = 15_000) {
  const start = Date.now();
  for (;;) {
    const v = await f();
    if (v) return v;
    if (Date.now() - start > ms) throw new Error(`Timed out: ${what}`);
    await sleep(120);
  }
}
/** Where the widget is on the screen. The search fails when any window closes while it runs. */
const widget = async () => {
  const id = await until("the widget", () => { try { return x("search", "--onlyvisible", "--name", "VoiceFlow AI widget").split("\n").at(-1); } catch { return null; } });
  const g = Object.fromEntries(x("getwindowgeometry", "--shell", id).split("\n").map((l) => l.split("=")));
  return { x: +g.X, y: +g.Y, w: +g.WIDTH, h: +g.HEIGHT };
};
const widgetIsShown = () => { try { return x("search", "--onlyvisible", "--name", "VoiceFlow AI widget") !== ""; } catch { return false; } };
const [SCREEN_W, SCREEN_H] = x("getdisplaygeometry").split(" ").map(Number);
let checks = 0;
const began = Date.now();
function check(what, ok, detail = "") {
  if (!ok) throw new Error(`FAILED: ${what} ${detail}`);
  checks++;
  console.log(`  ok  ${what} (${((Date.now() - began) / 1000).toFixed(0)} s)`);
}

/* The app's window, through WebDriver. */
let session;
async function wd(method, path, body) {
  const r = await fetch(`http://127.0.0.1:${PORT}${path}`, { method, body: body && JSON.stringify(body) });
  const { value } = await r.json();
  if (!r.ok) throw new Error(`${value.error}: ${value.message}`);
  return value;
}
const js = (code, ...args) => wd("POST", `/session/${session}/execute/sync`, { script: `return (${code})(...arguments)`, args });
const see = (text, ms) => until(`“${text}” on the page`, () => js((t) => document.body.innerText.includes(t), text), ms);
const FIND = `(name) => [...document.querySelectorAll("button, [role=radio], [role=switch], label, a")].find((e) => e.offsetParent && !e.disabled && (e.getAttribute("aria-label") ?? e.innerText).trim().replace(/\\s+/g, " ").startsWith(name))`;
const click = async (name) => {
  await until(`a button “${name}”`, () => js(`(n) => !!(${FIND})(n)`, name));
  await js(`(n) => (${FIND})(n).click()`, name);
};
const fill = (label, value) =>
  js((l, v) => {
    const field = document.getElementById([...document.querySelectorAll("label")].find((e) => e.innerText.startsWith(l)).htmlFor);
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), "value").set.call(field, v);
    field.dispatchEvent(new Event(field.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  }, label, value);
const phase = (p, ms) => until(`the session to be ${p}`, async () => { const s = await wd("POST", `/session/${session}/execute/async`, { script: `window.__TAURI_INTERNALS__.invoke("session_state").then(arguments[0])`, args: [] }); return s.phase === p && s; }, ms);

let driver;
async function launch() {
  driver = spawn("tauri-driver", ["--port", String(PORT), "--native-port", String(PORT + 1)], { env: { ...process.env, VOICEFLOW_DATA_DIR: data }, stdio: process.env.VF_DEBUG ? "inherit" : "ignore" });
  await until("tauri-driver", () => fetch(`http://127.0.0.1:${PORT}/status`).then(() => true, () => false));
  session = (await wd("POST", "/session", { capabilities: { alwaysMatch: { "tauri:options": { application: APP } } } })).sessionId;
}
async function quit() {
  // Closing the window leaves the app in the tray, so it is ended by its process.
  let pid;
  try { pid = Number(x("getwindowpid", x("search", "--name", "^VoiceFlow AI$").split("\n")[0])); } catch { /* it is not running */ }
  await wd("DELETE", `/session/${session}`).catch(() => {});
  driver.kill();
  if (pid) {
    const running = () => { try { return process.kill(pid, 0); } catch { return false; } };
    if (running()) process.kill(pid);
    await until("the app to end", () => !running(), 5000);
  }
}

let pad;
async function openPad() {
  pad = spawn("mousepad", ["--disable-server"], { stdio: "ignore" });
  const id = await until("Mousepad", () => { try { return x("search", "--onlyvisible", "--pid", String(pad.pid)).split("\n").at(-1); } catch { return null; } });
  x("windowactivate", "--sync", id);
  await sleep(500);
  return id;
}
/** What is really in Mousepad, copied from it as a person would. */
async function padText(id) {
  x("windowactivate", "--sync", id);
  await sleep(200);
  setClipboard("-");
  key("ctrl+a");
  await sleep(150);
  key("ctrl+c");
  await sleep(300);
  const t = clipboard();
  key("ctrl+End");
  return t === "-" ? "" : t;
}
const heard = (t) => WORDS.every((w) => t.toLowerCase().includes(w.toLowerCase()));

async function dictate({ during, file = VF_SPEECH } = {}) {
  key("ctrl+shift+space");
  await phase("recording", 4000);
  await play(file);
  await during?.();
  key("ctrl+shift+space");
}

try {
  console.log("First start");
  await launch();
  await see("Set it up");
  shot("1-welcome");
  await click("Set it up");
  await see("Let’s check your microphone");
  await sleep(800);
  void play(VF_SPEECH);
  await see("We can hear you", 8000);
  check("the microphone test hears real sound", true);
  shot("2-microphone");
  await click("Continue");
  await see("In use");
  check("the speech model is found", true);
  await click("Continue");
  await see("Add AI rewriting");
  if (VF_LLM) {
    await fill("Service", "custom");
    await fill("Address", VF_LLM);
    await fill("Model", "qwen2.5-3b");
    await click("Test");
    await see("It works. The service answered.", 10_000);
    check("the AI provider answers", true);
    await click("Save");
    await see("Provider saved");
  }
  await click(VF_LLM ? "Continue" : "Skip for now");
  await see("Try the shortcut");
  await play(VF_SPEECH); // Nothing may be recorded before the shortcut.
  check("nothing is recorded before the shortcut", (await phase("idle", 1000)).phase === "idle");
  await dictate();
  const first = await phase("completed", 90_000);
  await see("That’s all there is to it");
  check("the global shortcut records and the words are right", heard(first.outcome.text), first.outcome.text);
  console.log(`      “${first.outcome.text}”`);
  if (VF_LLM) check("cleaning up adds nothing", first.outcome.mode === "clean" && !first.outcome.transform_error && !/subject:|your name/i.test(first.outcome.text), JSON.stringify(first.outcome));
  shot("3-try-it");
  await click("Start using VoiceFlow");
  await see("clean text");
  await sleep(700);
  check("the widget stays away while VoiceFlow is in front", !widgetIsShown());

  const settings = (change) => js((c) => window.__TAURI_INTERNALS__.invoke("bootstrap").then((b) => window.__TAURI_INTERNALS__.invoke("save_settings", { settings: { ...b.settings, ...c } })), change);
  await settings({ mode: "raw" }); // A small model on this computer is slow, and one answer from it is enough.

  console.log("Dictating into Mousepad");
  const id = await openPad();
  await sleep(1200);
  const rest = await widget();
  check("the widget rests at the bottom centre", Math.abs(rest.x + rest.w / 2 - SCREEN_W / 2) <= 1 && rest.y + rest.h <= SCREEN_H && rest.h < 100 && rest.w < 300, JSON.stringify(rest));
  setClipboard("the user's own clipboard");
  await dictate({ during: () => shot("4-widget-recording") });
  await sleep(600);
  shot("5-widget-processing");
  const shown = await phase("completed", 90_000);
  await sleep(900);
  shot("6-widget-preview");
  check("the text waits in the widget by default", !shown.outcome.delivered && (await padText(id)) === "");
  setClipboard("the user's own clipboard");

  // The widget's Insert button, pressed with the real mouse.
  const g = await widget();
  check("the widget grows upwards and stays centred", Math.abs(g.x + g.w / 2 - (rest.x + rest.w / 2)) <= 1 && g.y + g.h === rest.y + rest.h && g.h > rest.h, JSON.stringify([rest, g]));
  x("mousemove", String(g.x + 66), String(g.y + g.h - 44));
  await sleep(200);
  shot("7-widget-insert");
  x("click", "1");
  const sent = await until("the insertion", async () => { const s = await phase("completed", 2000).catch(() => null); return s?.outcome.delivered && s; }, 8000);
  await sleep(500);
  check("the clipboard is put back", clipboard() === "the user's own clipboard", clipboard());
  const text = await padText(id);
  check("Insert puts the text into Mousepad", text === shown.outcome.text, JSON.stringify([text, shown.outcome.text, sent.outcome.delivery]));
  shot("8-inserted");

  console.log("Straight into the app");
  await settings({ insert_mode: "auto" });
  await sleep(400);
  x("windowactivate", "--sync", id);
  key("Return");
  await dictate();
  // The user goes on working somewhere else, so the text must still reach the first window.
  const other = await (async () => { const first = pad; const o = await openPad(); const p = pad; pad = first; return { id: o, proc: p }; })();
  const auto = await phase("completed", 90_000);
  await until("the insertion", async () => (await phase("completed", 2000)).outcome.delivered, 8000);
  await sleep(500);
  check("the text goes to the window where the dictation began", heard(await padText(id)) && (await padText(other.id)) === "");
  check("it is there twice now", (await padText(id)).length > text.length + 10);

  console.log("When the window is gone");
  const before = await padText(id);
  x("windowactivate", "--sync", other.id);
  await sleep(300);
  await dictate();
  other.proc.kill();
  const gone = await phase("completed", 90_000);
  await sleep(1200);
  const after = await phase("completed", 2000);
  check("nothing is inserted anywhere else", !after.outcome.delivered && heard(gone.outcome.text) && (await padText(id)) === before, JSON.stringify(after.outcome));
  console.log(`      says: ${after.outcome.delivery}`);

  console.log("Cancel, silence and a second press");
  x("windowactivate", "--sync", id);
  key("ctrl+shift+space");
  await phase("recording", 4000);
  await sleep(700);
  key("Escape");
  await phase("idle", 3000);
  check("Escape discards the recording", true);
  // Started in VoiceFlow, and then the user goes back to Mousepad.
  const main = x("search", "--onlyvisible", "--name", "^VoiceFlow AI$").split("\n").at(-1);
  x("windowactivate", "--sync", main);
  await sleep(500);
  key("ctrl+shift+space");
  await phase("recording", 4000);
  await sleep(500);
  const alone = !widgetIsShown();
  x("windowactivate", "--sync", id);
  await sleep(1000);
  check("leaving VoiceFlow keeps the recording visible", alone && widgetIsShown());
  key("ctrl+shift+space");
  const silent = await phase("error", 20_000);
  check("silence is reported, not invented", silent.error.code === "no_speech", JSON.stringify(silent.error));
  await sleep(900);
  check("the message follows the user", widgetIsShown());
  shot("9-silence");
  key("Escape");
  await sleep(300);
  await js(() => window.__TAURI_INTERNALS__.invoke("session_cancel"));
  await sleep(1500);
  const back = await widget();
  check("the widget is back where it was", JSON.stringify(back) === JSON.stringify(rest), JSON.stringify([rest, back]));
  x("mousemove", String(back.x + back.w - 30), String(back.y + back.h - 40));
  x("mousedown", "1");
  await sleep(300);
  for (let i = 0; i < 10; i++) {
    x("mousemove_relative", "--", "-30", "-25");
    await sleep(30);
  }
  x("mouseup", "1");
  await sleep(1000);
  const moved = await widget();
  check("the widget can be dragged", moved.x === rest.x - 300 && moved.y === rest.y - 250, JSON.stringify([rest, moved]));

  console.log("After a restart");
  await quit();
  await launch();
  await see("Dictate");
  await click("History");
  await until("the history", () => js((ws) => ws.every((w) => document.body.innerText.toLowerCase().includes(w)), WORDS.map((w) => w.toLowerCase())));
  check("history is still there", true);
  x("windowactivate", "--sync", id);
  await sleep(1200);
  const again = await widget();
  check("the widget is where it was dragged to", JSON.stringify(again) === JSON.stringify(moved), JSON.stringify([moved, again]));
  await sleep(1500);
  shot("10-history");
  console.log(`\n${checks} checks passed.`);
} catch (e) {
  shot("failed");
  console.error(`\n${e.stack} ${e.cause ?? ""}`);
  if (session) console.error(await wd("POST", `/session/${session}/execute/sync`, { script: "return document.body.innerText.slice(0, 1200)", args: [] }).catch(() => ""));
  process.exitCode = 1;
} finally {
  pad?.kill();
  await quit();
  if (existsSync(data)) rmSync(data, { recursive: true, force: true });
}
