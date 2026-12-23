import { connect, expect, submit, withApp } from "./app";

const PASS = "correct-horse-battery";
const test = withApp({ APP_USERS: `asha:${PASS},ravi:other-long-passcode` });

test("a shared server asks who you are and keeps people apart", async ({ page, browser, app }) => {
  await page.goto("/history");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel(/^Name/).fill("asha");
  await page.getByLabel("Passcode").fill("wrong");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: /./ }).first()).toBeVisible();
  await page.getByLabel("Passcode").fill(PASS);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/history$/);

  const cookie = (await page.context().cookies())[0];
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  await connect(page);
  await submit(page);
  await expect(page.getByRole("heading", { name: "Your council" })).toBeVisible();
  const address = page.url();

  const other = await browser.newContext({ baseURL: app.url });
  const ravi = await other.newPage();
  await ravi.goto(address);
  await ravi.getByLabel(/^Name/).fill("ravi");
  await ravi.getByLabel("Passcode").fill("other-long-passcode");
  await ravi.getByRole("button", { name: "Sign in" }).click();
  await ravi.waitForURL(address);
  await expect(ravi.getByText(/pickles/)).toHaveCount(0);
  await ravi.goto("/history");
  await expect(ravi.getByText(/pickles/)).toHaveCount(0);
  await other.close();

  await page.goto("/settings?tab=data");
  await expect(page.getByRole("tab", { name: "Privacy and data" })).toBeInViewport();
  await page.getByRole("button", { name: "Sign out on this device" }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto(address);
  await expect(page).toHaveURL(/\/login/);
});

test("guessing passcodes is slowed down", async ({ request }) => {
  const codes: number[] = [];
  for (let i = 0; i < 25; i++) codes.push((await request.post("/api/login", { data: { name: "ravi", passcode: `guess-${i}` } })).status());
  expect(codes[0]).toBe(401);
  expect(codes).toContain(429);
});
