import { test, expect, type Page } from "@playwright/test";
async function navigate(page: Page, name: string) {
  if (
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .isVisible()
  )
    await page
      .getByRole("button", { name: "Open navigation", exact: true })
      .click();
  await page
    .locator(".sidebar nav")
    .getByRole("button", { name, exact: true })
    .click();
}
async function importQuestion(page: Page) {
  await navigate(page, "Learning");
  await page
    .getByRole("button", { name: "Import questions", exact: true })
    .first()
    .click();
  await page.getByLabel("Import data", { exact: true }).fill(
    JSON.stringify([
      {
        title: "Two Sum",
        url: "https://leetcode.com/problems/two-sum/",
        difficulty: "easy",
        topic: "Arrays",
        source: "Test fixture",
      },
    ]),
  );
  await page.getByRole("button", { name: "Preview import" }).click();
  await expect(page.getByText("1 unique problems ready")).toBeVisible();
  await page.getByRole("button", { name: "Confirm import" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-01-01T12:30:00Z"));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Make room for your next step." }),
  ).toBeVisible();
});
test("honest empty workspace with responsive layout", async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await expect(
    page.getByText("Local workspace · saved in this browser, not backed up"),
  ).toBeVisible();
  await expect(
    page.locator(".stat-strip").getByText("Sessions completed"),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("today.png"), fullPage: true });
  expect(errors).toEqual([]);
});
test("capture survives reload and stays an uncommitted idea", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Quick capture", exact: true })
    .click();
  await page
    .getByLabel("What’s on your mind?")
    .fill("Build a better interview practice tool");
  await page.getByLabel("Type", { exact: true }).selectOption("idea");
  await page.getByRole("button", { name: "Save to inbox" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.reload();
  await navigate(page, "Library");
  await page.getByRole("button", { name: /^Inbox/ }).click();
  await expect(
    page.getByText("Build a better interview practice tool"),
  ).toBeVisible();
  await navigate(page, "Goals");
  await expect(page.getByText("What are you working toward?")).toBeVisible();
});
test("imports, deduplicates, logs an assisted attempt, and creates revision", async ({
  page,
}) => {
  await importQuestion(page);
  await importQuestion(page);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Log attempt", exact: true }).click();
  await page.getByLabel("Assistance level").selectOption("4");
  await page
    .getByLabel("Mistake category (optional)")
    .fill("Boundary condition");
  await page
    .getByLabel("Key insight (optional)")
    .fill("Check the invariant before moving pointers");
  await page.getByRole("button", { name: "Save learning result" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page
      .locator(".metric")
      .filter({ hasText: "Independent solutions" })
      .locator("strong"),
  ).toHaveText("0");
  await page.getByRole("button", { name: /^Revision/ }).click();
  await expect(
    page.getByText("Relearn and reconstruct without the solution"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Record review" }).click();
  await page.getByRole("button", { name: "Save learning result" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "History", exact: true }).click();
  await expect(page.getByText("correct · A4", { exact: true })).toBeVisible();
  await expect(page.getByText("correct · A0", { exact: true })).toBeVisible();
});
test("plans a task, preserves the active session, and captures a result", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Add your first task", exact: true })
    .click();
  await page.getByLabel("Task title").fill("Implement a tested endpoint");
  await page.getByLabel("Domain", { exact: true }).selectOption("development");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add task", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Plan my day" }).click();
  await expect(
    page.getByText("A realistic plan, with room to breathe."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Start focusing" }).click();
  await expect(page.locator(".focus-bar")).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(page.getByText("SESSION PAUSED")).toBeVisible();
  await page.reload();
  await expect(page.getByText("SESSION PAUSED")).toBeVisible();
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page
    .getByLabel("What did you learn or produce?")
    .fill("Built and tested an endpoint with validation.");
  await page.getByRole("button", { name: "Complete session" }).click();
  await expect(page.locator(".focus-bar")).toHaveCount(0);
  await navigate(page, "Library");
  await expect(
    page.getByText("Built and tested an endpoint with validation."),
  ).toBeVisible();
});
test("exports a valid backup and works after an offline reload", async ({
  page,
  context,
}) => {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Make room for your next step." }),
  ).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Make room for your next step." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Quick capture", exact: true })
    .click();
  await page
    .getByLabel("What’s on your mind?")
    .fill("Captured with no network");
  await page.getByRole("button", { name: "Save to inbox" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await navigate(page, "Settings");
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: /Portable JSON backup/ }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toMatch(/learningos-.*\.json/);
  const stream = await file.createReadStream();
  let raw = "";
  for await (const chunk of stream!) raw += chunk.toString();
  const backup = JSON.parse(raw);
  expect(backup.data.inbox_items[0].content).toBe("Captured with no network");
  expect(backup.checksum).toHaveLength(64);
  await context.setOffline(false);
});

test("basic accessibility on Today and capture form", async ({ page }) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  let results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    results.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        summary: n.failureSummary,
      })),
    })),
  ).toEqual([]);
  await page
    .getByRole("button", { name: "Quick capture", exact: true })
    .click();
  results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    results.violations.map((v) => ({
      id: v.id,
      nodes: v.nodes.map((n) => ({
        target: n.target,
        summary: n.failureSummary,
      })),
    })),
  ).toEqual([]);
});

test("goals and notes can be edited without duplicate records", async ({
  page,
}) => {
  await navigate(page, "Goals");
  await page
    .getByRole("button", { name: "Add goal or milestone", exact: true })
    .click();
  await page.getByLabel("Goal title").fill("Internship preparation");
  await page.getByLabel("Estimated remaining hours").fill("20");
  await page.getByRole("button", { name: "Save goal", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit goal", exact: true }).click();
  await expect(page.getByLabel("Goal title")).toHaveValue(
    "Internship preparation",
  );
  await page.getByLabel("Estimated remaining hours").fill("12");
  await page.getByRole("button", { name: "Save goal", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".goal-cards>.panel")).toHaveCount(1);
  await expect(
    page.locator(".goal-cards").getByText("12h", { exact: true }),
  ).toBeVisible();
  await navigate(page, "Library");
  await page
    .getByRole("button", { name: "Add to library", exact: true })
    .click();
  await page.getByLabel("Title", { exact: true }).fill("My explanation");
  await page
    .getByLabel("Your notes (Markdown supported as plain text)")
    .fill("First explanation");
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByRole("button", { name: "Edit note", exact: true }).click();
  await page
    .getByLabel("Your notes (Markdown supported as plain text)")
    .fill("Improved explanation");
  await page.getByRole("button", { name: "Save note", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByText("Improved explanation", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".note-card")).toHaveCount(1);
});

test("an unfinished task can be edited and deferred without duplication", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Add your first task", exact: true })
    .click();
  await page.getByLabel("Task title").fill("Practice a useful pattern");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Add task", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.getByText("Manage unfinished tasks", { exact: true }).click();
  await page.getByRole("button", { name: "Edit task", exact: true }).click();
  await expect(page.getByLabel("Task title")).toHaveValue(
    "Practice a useful pattern",
  );
  await page.getByLabel("Duration (minutes)").fill("30");
  await page.getByLabel("Task availability").selectOption("deferred");
  await page.getByRole("button", { name: "Save task", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator(".task-manager .task-row")).toHaveCount(1);
  await expect(
    page.locator(".task-manager").getByText("deferred · 30 min"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Plan my day" }).click();
  await expect(
    page.getByRole("button", { name: "Start focusing", exact: true }),
  ).toHaveCount(0);
});
