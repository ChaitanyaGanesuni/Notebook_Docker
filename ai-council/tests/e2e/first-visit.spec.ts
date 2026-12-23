import { expect, fitsTheScreen, PROBLEM, withApp } from "./app";

// A fresh install: no key, no endpoint, nothing.
const test = withApp({}, { connected: false });

test("without a key the app says so, keeps the text and invents nothing", async ({ page, app }) => {
  await page.goto("/new");
  await expect(page.getByText("No AI model is connected yet")).toBeVisible();
  await expect(page.getByText("Add an Anthropic API key.")).toBeVisible();
  await page.getByLabel("What do you need to decide?").fill(PROBLEM);
  await page.getByRole("button", { name: "Brief the Chairman" }).click();
  await expect(page.getByRole("alert").getByRole("link", { name: "Open settings" })).toBeVisible();
  await page.getByRole("alert").getByRole("link", { name: "Open settings" }).click();
  await expect(page.getByText("A Claude subscription does not include API use")).toBeVisible();
  await page.getByRole("button", { name: "Test the connection" }).click();
  await expect(page.getByText("It works")).toHaveCount(0);
  await page.goto("/new");
  await expect(page.getByLabel("What do you need to decide?")).toHaveValue(PROBLEM);
  await page.goto("/history");
  await expect(page.getByRole("link", { name: /pickles/ })).toHaveCount(0);
  expect(app.model.calls).toHaveLength(0);
});

test("the sample meeting works without a key and is labelled on every screen", async ({ page, app }) => {
  await page.goto("/new");
  await page.getByRole("button", { name: /sample/i }).first().click();
  await page.waitForURL(/\/session\//);
  await expect(page.getByText(/sample/i).first()).toBeVisible();
  await page.getByRole("button", { name: "Start the meeting" }).click();
  await expect(page.getByRole("tab", { name: "Verdict" })).toBeVisible({ timeout: 50_000 });
  await expect(page.getByText(/sample/i).first()).toBeVisible();
  await fitsTheScreen(page);
  expect(app.model.calls).toHaveLength(0);
});

test("every main screen opens and fits the phone", async ({ page }) => {
  for (const path of ["/", "/new", "/history", "/settings", "/session/not-there"]) {
    await page.goto(path);
    await expect(page.locator("h1").first()).toBeVisible();
    await fitsTheScreen(page);
  }
});

test("it can be installed, and opens a clear page when there is no connection", async ({ page, context, request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest).toMatchObject({ display: "standalone", start_url: "/" });
  const sizes = manifest.icons.map((icon: { sizes: string }) => icon.sizes);
  expect(sizes).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);

  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  // Chrome's own check for whether a site can be installed. Test pages always run in a private window.
  const { installabilityErrors } = await (await context.newCDPSession(page)).send("Page.getInstallabilityErrors");
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([]);

  await page.reload();
  await context.setOffline(true);
  await page.goto("/history");
  await expect(page.getByText(/offline|no connection/i).first()).toBeVisible();
  await context.setOffline(false);
});

test("pages carry the security headers", async ({ request }) => {
  const headers = (await request.get("/")).headers();
  expect(headers["content-security-policy"]).toContain("default-src 'self'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-powered-by"]).toBeUndefined();
});
