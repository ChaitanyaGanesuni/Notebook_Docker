import { readFileSync } from "node:fs";
import { connect, expect, fitsTheScreen, PROBLEM, submit, withApp } from "./app";

const test = withApp();

test("from a problem to a finished plan, on a phone", async ({ page, app }) => {
  await connect(page);

  await test.step("the Chairman reads the problem and picks a council", async () => {
    await submit(page);
    await expect(page.getByRole("heading", { name: "Your council" })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Remove / })).not.toHaveCount(0);
    await expect(page.getByText(/About \d+ model calls/)).toBeVisible();
    await fitsTheScreen(page);
  });

  await test.step("a poster opens to show how that person thinks, and that this is a simulation", async () => {
    await page.getByRole("button", { name: "About Charlie Munger" }).click();
    const sheet = page.getByRole("dialog", { name: "Charlie Munger" });
    await expect(sheet.getByRole("heading", { name: "How Charlie Munger thinks" })).toBeVisible();
    await expect(sheet.getByText(/real people take no part in this app/)).toBeAttached();
    await page.keyboard.press("Escape");
    await expect(sheet).toBeHidden();
  });

  const members = await test.step("the person changes the council", async () => {
    await page.getByRole("button", { name: "Remove Kunal Shah" }).click();
    await page.getByRole("button", { name: "Add an expert" }).click();
    await page.getByRole("button", { name: "Add Elon Musk" }).click();
    await expect(page.getByRole("button", { name: "Remove Elon Musk" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Remove Kunal Shah" })).toHaveCount(0);
    return (await page.getByRole("button", { name: /^Remove / }).evaluateAll((all) => all.map((b) => b.getAttribute("aria-label")!.slice(7)))).sort();
  });

  await test.step("the experts speak live, one word after another", async () => {
    await page.getByRole("button", { name: "Start the meeting" }).click();
    await expect(page.getByRole("button", { name: "Stop the meeting" })).toBeVisible();
    // What is on screen must be what the model is sending, before the model has finished.
    await expect(page.getByText(/Speaking as \w+: on Should I sell/).first()).toBeVisible();
    await expect(page.getByRole("list", { name: "Meeting progress" })).toBeVisible();
    await fitsTheScreen(page);
  });

  await test.step("the verdict arrives with votes and dissent", async () => {
    await expect(page.getByRole("tab", { name: "Verdict" })).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText(/Run a capped test of Should I sell homemade pickles/).first()).toBeVisible();
    const verdict = page.getByRole("region", { name: "The council's verdict" });
    await expect(verdict.getByRole("listitem")).toHaveCount(members.length);
    await expect(verdict.getByText(/^(Yes|Yes, if|No|Need info)$/)).toHaveCount(members.length);
    await expect(page.getByRole("heading", { name: "Dissent" })).toBeVisible();
    await expect(page.getByText("was decided by the size of the first step").first()).toBeVisible();
    await fitsTheScreen(page);
  });

  await test.step("each expert was asked separately and saw nobody else's opening", async () => {
    const openings = app.model.calls.filter((c) => c.step === "analysis");
    expect(openings).toHaveLength(members.length);
    for (const call of openings) expect(call.user).not.toContain("Speaking as");
    expect(app.model.calls.filter((c) => c.step === "ballot")).toHaveLength(members.length);
    expect(new Set(app.model.calls.filter((c) => c.step === "debate_turn").map((c) => c.agent))).toContain("devils_advocate");
  });

  await test.step("the full record shows the debate", async () => {
    await page.getByRole("tab", { name: "Full record" }).click();
    await expect(page.getByText(/says the time spent cannot be recovered/).first()).toBeAttached();
    await expect(page.getByText(/with a smaller first step/).first()).toBeAttached();
  });

  await test.step("a plan is written, and spending needs approval", async () => {
    await page.getByRole("tab", { name: "Plan and documents" }).click();
    await page.getByRole("button", { name: "Write the plan" }).click();
    await page.getByText("Pay for a listing", { exact: true }).click();
    await page.locator("details[open]").getByLabel("Status").selectOption({ label: "In progress" });
    const dialog = page.getByRole("dialog", { name: "Approve this task?" });
    await expect(dialog.getByText("You carry it out yourself")).toBeVisible();
    await dialog.getByRole("button", { name: "I approve this" }).click();
    await expect(page.getByText(/You approved this on/)).toBeVisible();
    await fitsTheScreen(page);
  });

  await test.step("the files can be saved", async () => {
    for (const [label, start] of [["PDF", "%PDF"], ["Spreadsheet", "PK"], ["Markdown", "# "], ["JSON", "{"]]) {
      const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: new RegExp(label) }).click()]);
      expect(readFileSync(await file.path(), "latin1").startsWith(start)).toBe(true);
    }
  });

  await test.step("the meeting is in the history and opens again", async () => {
    await page.goto("/history");
    await page.getByLabel("Search meetings").fill("pickles");
    await page.getByRole("link", { name: /pickles/ }).first().click();
    await expect(page.getByRole("tab", { name: "Verdict" })).toBeVisible();
    await page.getByRole("tab", { name: "Plan and documents" }).click();
    await expect(page.getByText("Pay for a listing", { exact: true })).toBeVisible();
  });
});

test("the Chairman asks when something essential is missing", async ({ page, app }) => {
  await connect(page);
  app.model.script = (c) => (c.step === "brief" && !c.user.includes("No loans") ? { patch: { missing_information: [{ item: "Can you borrow?", essential: true, question: "Would you take a loan?" }] } } : undefined);
  await submit(page);
  await page.getByLabel("Would you take a loan?").fill("No loans at all");
  await page.getByRole("button", { name: "Send answers" }).click();
  await expect(page.getByRole("heading", { name: "Your council" })).toBeVisible();
  expect(app.model.calls.at(-1)!.user).toContain("No loans at all");
});

test("a failing provider is shown as a failure, and the meeting resumes where it stopped", async ({ page, app }) => {
  await connect(page);
  await submit(page);
  await expect(page.getByRole("heading", { name: "Your council" })).toBeVisible();
  app.model.script = (c) => (c.step === "ballot" ? { status: 401, message: "key revoked" } : undefined);
  await page.getByRole("button", { name: "Start the meeting" }).click();
  await expect(page.getByText("Stopped by a problem")).toBeVisible({ timeout: 45_000 });
  await expect(page.getByRole("tab", { name: "Verdict" })).toHaveCount(0);
  await fitsTheScreen(page);
  const openings = app.model.calls.filter((c) => c.step === "analysis").length;
  app.model.script = null;
  await page.getByRole("button", { name: "Resume the meeting" }).click();
  await expect(page.getByRole("tab", { name: "Verdict" })).toBeVisible({ timeout: 45_000 });
  // Work already paid for is not bought twice.
  expect(app.model.calls.filter((c) => c.step === "analysis")).toHaveLength(openings);
});

test("a meeting can be stopped, survives a reload and a lost connection", async ({ page, context }) => {
  await connect(page);
  await submit(page);
  await page.getByRole("button", { name: "Start the meeting" }).click();
  await expect(page.getByText(/Speaking as/).first()).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Stop the meeting" })).toBeVisible();
  await context.setOffline(true);
  await expect(page.getByText(/You are offline/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/You are offline/)).toHaveCount(0);

  await page.getByRole("button", { name: "Stop the meeting" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Stop the meeting" }).click();
  await expect(page.getByText("Paused", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Resume the meeting" }).click();
  await expect(page.getByRole("tab", { name: "Verdict" })).toBeVisible({ timeout: 45_000 });
});

test("private numbers are pointed out before anything is sent", async ({ page, app }) => {
  await connect(page);
  app.model.reset();
  await page.goto("/new");
  await expect(page.getByText("Your text goes to your custom endpoint (test/model).")).toBeVisible();
  await page.getByLabel("What do you need to decide?").fill(`${PROBLEM} My card is 4111 1111 1111 1111.`);
  await page.getByRole("button", { name: "Brief the Chairman" }).click();
  await expect(page.getByRole("button", { name: "Send it anyway" })).toBeVisible();
  expect(app.model.calls).toHaveLength(0);
});
