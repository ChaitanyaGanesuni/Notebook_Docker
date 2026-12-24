import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { env } from "../playwright.config";

const PASSWORD = "correct horse battery";
const iso = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000).toISOString().replace("Z", "000Z");

/** An account as the desktop app makes it, with a way to call the API for it. */
async function account(request: APIRequestContext, name: string) {
  const email = `${name}@example.com`;
  const post = (path: string) => request.post(`/api/v1/auth/${path}`, { data: { email, password: PASSWORD } });
  let r = await post("register");
  // After a failed test, a new worker starts here again.
  if (r.status() === 409) r = await post("login");
  expect(r.ok()).toBe(true);
  const headers = { Authorization: `Bearer ${(await r.json()).access_token}` };
  return {
    email,
    push: async (data: object) => expect((await request.post("/api/v1/sync/push", { data, headers })).ok()).toBe(true),
    pull: async () => (await (await request.get("/api/v1/sync/pull?transcripts=true", { headers })).json()).changes,
  };
}
const admin = (...args: string[]) => execFileSync("uv", ["run", "--no-sync", "python", "-m", "voiceflow_api.cli", ...args], { cwd: "../../services", env: { ...process.env, ...env } });

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}
const open = (page: Page, name: string) => page.getByRole("navigation").getByRole("link", { name }).click();
const transcript = (raw: string, final: string, minutes: number) => ({ id: randomUUID(), created_at: iso(minutes), updated_at: iso(minutes), raw_text: raw, final_text: final, mode: "email", language: "en", segments: [], provider: "This computer", model: "small", word_count: 6, duration_ms: 9000, target_app: "Outlook" });

let asha: Awaited<ReturnType<typeof account>>;
let ravi: typeof asha;
test.beforeAll(async ({ playwright, baseURL }) => {
  const request = await playwright.request.newContext({ baseURL });
  asha = await account(request, "asha");
  ravi = await account(request, "ravi");
  admin("set-plan", asha.email, "business");
});

// A page must never log an error, whatever the test checks.
let problems: string[] = [];
test.beforeEach(({ page }) => {
  problems = [];
  page.on("pageerror", (e) => problems.push(String(e)));
  page.on("console", (m) => m.type() === "error" && !/status of (401|402|404|409|422)/.test(m.text()) && problems.push(m.text()));
});
test.afterEach(() => expect(problems).toEqual([]));

test("sign up, stay signed in, sign out", async ({ page, context }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Create an account" }).click();
  await page.getByLabel("Email").fill("meera@example.com");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("alert")).toContainText("at least 10 characters");
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Your documents will be here" })).toBeVisible();

  // Nothing that opens the account can be read by a script.
  expect(await page.evaluate(() => document.cookie + JSON.stringify({ ...localStorage, ...sessionStorage }))).toBe("{}");
  const [cookie] = await context.cookies(page.url().replace(/#.*/, "") + "api/v1/auth");
  expect(cookie).toMatchObject({ name: "voiceflow_refresh", httpOnly: true, sameSite: "Strict" });

  await page.reload();
  await expect(page.getByRole("heading", { name: "Documents", exact: true })).toBeVisible();
  await open(page, "Account");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("a wrong password is refused", async ({ page }) => {
  await signIn(page, asha.email, "not the password");
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeEnabled();
});

test("documents: write, save, search, download, delete, and reach the desktop", async ({ page }) => {
  await asha.push({ documents: [{ id: randomUUID(), created_at: iso(60), updated_at: iso(60), title: "From the desktop", content: "# Plan\n- one", kind: "document" }] });
  await signIn(page, asha.email);
  await expect(page.getByRole("button", { name: /From the desktop/ })).toBeVisible();
  await page.getByRole("button", { name: "New document" }).click();
  await page.getByLabel("Title").fill("Release: notes");
  await page.getByLabel("Document text").fill("Everything is ready.");
  await expect(page.getByRole("status").filter({ hasText: "Saving…" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Saved" })).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download as Markdown" }).click()]);
  expect(file.suggestedFilename()).toBe("Release notes.md");
  expect(readFileSync(await file.path(), "utf8")).toBe("# Release: notes\n\nEverything is ready.\n");
  expect((await asha.pull()).documents.map((d: { title: string }) => d.title)).toContain("Release: notes");

  // The last words are kept when the document is closed right after typing.
  await page.getByLabel("Document text").fill("Everything is ready. Really.");
  await page.getByRole("button", { name: "All documents" }).click();
  await page.reload();
  await page.getByLabel("Search documents").fill("really");
  await expect(page.getByRole("button", { name: /From the desktop/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Release: notes/ }).click();
  await expect(page.getByLabel("Document text")).toHaveValue("Everything is ready. Really.");
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Nothing matches “really”.")).toBeVisible();
  expect((await asha.pull()).documents.find((d: { deleted_at: string }) => d.deleted_at)).toMatchObject({ content: "" });
});

test("a failed save is shown and can be repeated", async ({ page }) => {
  await signIn(page, asha.email);
  await page.getByRole("button", { name: /From the desktop/ }).click();
  await page.route("**/api/v1/documents/*", (r) => r.abort());
  await page.getByLabel("Document text").fill("Changed without a connection");
  await expect(page.getByText(/Not saved\. VoiceFlow Cloud can’t be reached/)).toBeVisible();
  problems = []; // The browser logs the broken connection.
  await page.unroute("**/api/v1/documents/*");
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("status").filter({ hasText: /^Saved$/ })).toBeVisible();
});

test("history: read, compare with what was said, delete", async ({ page }) => {
  await asha.push({ transcriptions: [transcript("um hi Priya the release is ready", "Subject: Release\n\nHi Priya,\n\nThe release is ready.", 5), transcript("second", "Second one.", 1500)] });
  await signIn(page, asha.email);
  await open(page, "History");
  await expect(page.getByRole("heading", { name: "Today" }).or(page.getByRole("heading", { name: "Yesterday" })).first()).toBeVisible();
  await page.getByRole("button", { name: /Release\. Hi Priya/ }).click();
  await expect(page.getByText("transcribed by This computer")).toBeVisible();
  await page.getByRole("radio", { name: "As spoken" }).click();
  await expect(page.getByText("um hi Priya the release is ready")).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("button", { name: /Release\. Hi Priya/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Second one/ })).toBeVisible();
});

test("team: invite, share a template, and what members may do", async ({ page, browser }) => {
  await signIn(page, asha.email);
  await open(page, "Team");
  await page.getByRole("button", { name: "Create a workspace" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Support");
  await page.getByRole("dialog").getByRole("button", { name: "Create" }).click();
  await page.getByRole("button", { name: "New template" }).click();
  await page.getByRole("dialog").getByLabel("Name").fill("Kind reply");
  await page.getByRole("dialog").getByLabel("Start from").selectOption("email");
  await page.getByRole("dialog").getByLabel("Instructions").fill("Thank the customer first.");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("heading", { name: "Kind reply" })).toBeVisible();
  await page.getByLabel("Invite by email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("nobody@example.com");
  await page.getByLabel("Invite by email").fill(ravi.email);
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByText("Invited, has not answered yet")).toBeVisible();

  const other = await (await browser.newContext({ reducedMotion: "reduce" })).newPage();
  await signIn(other, ravi.email);
  await open(other, "Team");
  await expect(other.getByRole("heading", { name: "Kind reply" })).toHaveCount(0);
  await other.getByRole("button", { name: "Join" }).click();
  await expect(other.getByRole("heading", { name: "Kind reply" })).toBeVisible();
  await expect(other.getByRole("button", { name: "New template" })).toHaveCount(0);
  await expect(other.getByLabel("Invite by email")).toHaveCount(0);
  await other.getByRole("button", { name: "Add to my templates" }).click();
  await expect(other.getByText("Added to your templates", { exact: false })).toBeVisible();
  expect((await ravi.pull()).templates.map((t: { name: string }) => t.name)).toEqual(["Kind reply"]);
  await other.close();
});

test("plan: real limits and no pretended payment", async ({ page }) => {
  await signIn(page, ravi.email);
  await open(page, "Plan");
  await expect(page.getByText("You have the Free plan.", { exact: false })).toBeVisible();
  await expect(page.getByRole("meter", { name: "Transcription" })).toHaveAttribute("aria-valuemax", "60");
  await expect(page.getByText("This server does not take payments.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: /Choose/ })).toHaveCount(0);
});

test("the look is remembered with the account", async ({ page }) => {
  await signIn(page, ravi.email);
  const stored = page.waitForResponse((r) => r.url().endsWith("/settings") && r.request().method() === "PUT");
  await page.getByRole("button", { name: "Use Modern Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await stored;
  await page.reload();
  await expect(page.getByRole("heading", { name: "Documents", exact: true })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});

for (const [name, size] of Object.entries({ phone: { width: 375, height: 740 }, tablet: { width: 768, height: 1024 } })) {
  test(`nothing is cut off on a ${name}`, async ({ page }) => {
    await page.setViewportSize(size);
    await signIn(page, asha.email);
    for (const [p, loaded] of Object.entries({ Documents: "From the desktop", History: "Second one.", Team: ravi.email, Plan: "Team workspaces", Account: "Account created" })) {
      await open(page, p);
      await expect(page.getByRole("heading", { level: 1, name: p })).toBeVisible();
      await expect(page.getByText(loaded).first()).toBeVisible();
      expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector("main")!.scrollWidth) - innerWidth)).toBeLessThanOrEqual(0);
    }
  });
}

test("delete the account with everything in it", async ({ page }) => {
  await signIn(page, ravi.email);
  await open(page, "Account");
  await page.getByRole("button", { name: "Delete account…" }).click();
  await page.getByRole("dialog").getByLabel("Your password").fill("wrong");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("dialog").getByText(/password/i).last()).toBeVisible();
  await page.getByRole("dialog").getByLabel("Your password").fill(PASSWORD);
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await signIn(page, ravi.email);
  await expect(page.getByRole("alert")).toBeVisible();
});
