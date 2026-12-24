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

  await test.step("and it can be played back to the end", async () => {
    await page.getByRole("button", { name: "Play the meeting" }).click();
    const player = page.getByRole("dialog", { name: "Meeting playback" });
    await expect(player.getByText(/^1 of 21/)).toBeVisible();
    // Long enough for several words to be shown one after another.
    await expect(player.locator("p[aria-label] .opacity-35").first()).toBeVisible();
    await page.waitForTimeout(1500);
    for (let i = 0; i < 21; i++) await page.keyboard.press("ArrowRight");
    await expect(player.getByRole("region", { name: "The council's verdict" })).toBeVisible();
    await player.getByRole("button", { name: "Close" }).click();
    await expect(player).toHaveCount(0);
  });
  expect(app.model.calls).toHaveLength(0);
});

test("the home screen introduces the council and says they are simulations", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("list", { name: "The council" }).getByRole("button")).toHaveCount(10);
  await expect(page.getByText(/real people take no part in this app and have not endorsed it/)).toBeVisible();
  await page.getByRole("button", { name: "Warren Buffett, Financial Analyst" }).click();
  await expect(page.getByRole("dialog", { name: "Warren Buffett" }).getByRole("link").first()).toHaveAttribute("href", /^https:/);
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
