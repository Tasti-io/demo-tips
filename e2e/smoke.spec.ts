/**
 * The smoke test: the page loads, a person decides the week's five exceptions, four
 * managers sign off, the payroll file downloads, and a member of staff reads their own
 * statement. Then the rules that are not settings, the old links, the theme, and the
 * phone width. Everything runs through the real API functions; nothing leaves localhost.
 */
import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";

test.skip(Boolean(process.env.MEDIA), "media capture run");

async function decideAll(page: Page) {
  await page.goto("/exceptions");
  const list = page.getByTestId("exceptions");
  await expect(list).toBeVisible();
  // Cash first: it has no suggestion, so it needs a choice before Decide is enabled.
  const cash = page.locator('[data-kind="no-cash"]');
  await cash.getByLabel("Enter what was in the jar").check();
  await cash.getByLabel("Cash tips declared").fill("41.75");
  await cash.getByRole("button", { name: "Decide" }).click();
  for (let left = 4; left > 0; left -= 1) {
    await expect(page.locator(".exception")).toHaveCount(left);
    await page.locator(".exception").first().getByRole("button", { name: "Decide" }).click();
  }
  await expect(page.getByTestId("all-decided")).toBeVisible();
}

test("a week from exceptions to the payroll file", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("to the cent");
  await expect(page.getByTestId("pool-flow")).toBeVisible();
  await expect(page.getByTestId("rooms").locator("a")).toHaveCount(4);
  await expect(page.getByRole("link", { name: /Exceptions/ })).toContainText("5");

  await decideAll(page);
  await expect(page.getByTestId("decided")).toContainText("$41.75");

  // Nothing is held any more, so the week adds up with nothing aside.
  await page.getByRole("link", { name: "Week", exact: true }).click();
  await expect(page.getByText("nothing waiting").first()).toBeVisible();

  for (const site of ["harbour", "lonsdale", "oakridge", "langley"]) {
    await page.goto(`/distribution?site=${site}`);
    const card = page.getByTestId("sign-off");
    await expect(card).toHaveAttribute("data-state", "open");
    await card.getByRole("button", { name: /^Sign off as/ }).click();
    await expect(card).toHaveAttribute("data-state", "signed");
  }

  await page.getByRole("link", { name: "Payroll", exact: true }).click();
  const payroll = page.getByTestId("payroll");
  await expect(payroll).toHaveAttribute("data-ready", "true");
  await expect(page.getByTestId("csv-preview")).toContainText("TIPS-NV");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download the file" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^harbour-tips-\d{4}-\d{2}-\d{2}-to-\d{4}-\d{2}-\d{2}\.csv$/);
  const csv = await readFile(await download.path(), "utf8");
  expect(csv.split("\n")[0]).toContain("employee_id");
  expect(csv).toContain("TIPS-NV");

  await page.getByRole("button", { name: "See it as a member of staff would" }).click();
  await expect(page).toHaveURL(/\/me/);
  const statement = page.getByTestId("statement");
  await expect(statement).toBeVisible();
  await expect(page.getByTestId("statement-status")).toContainText("Signed off by your manager");
});

test("changing a rule after sign-off lapses it", async ({ page }) => {
  await decideAll(page);
  await page.goto("/distribution?site=langley");
  const card = page.getByTestId("sign-off");
  await card.getByRole("button", { name: /^Sign off as/ }).click();
  await expect(card).toHaveAttribute("data-state", "signed");

  await page.goto("/policy");
  await page.getByRole("button", { name: "Day" }).click();
  await expect(page.getByTestId("movers")).toBeVisible();

  await page.goto("/distribution?site=langley");
  await expect(page.getByTestId("sign-off")).toHaveAttribute("data-state", "lapsed");
  await expect(page.getByText(/has lapsed/)).toBeVisible();
});

test("the director stays out of the pool until a person decides otherwise", async ({ page }) => {
  await page.goto("/distribution?site=harbour");
  await expect(page.getByTestId("people")).not.toContainText("Daniel Okafor");
  await page.goto("/exceptions");
  const card = page.locator('[data-kind="director"]');
  await expect(card).toContainText("ESA s.30.4");
  await expect(card.getByRole("link", { name: /s\.30\.4/ })).toHaveAttribute("href", /gov\.bc\.ca/);
  await card.getByRole("button", { name: "Decide" }).click();
  await page.goto("/distribution?site=harbour");
  await expect(page.getByTestId("people")).not.toContainText("Daniel Okafor");
  await expect(page.getByTestId("excluded")).toContainText("Daniel Okafor");
});

test("card fees cannot be switched on", async ({ page }) => {
  await page.goto("/policy");
  const fees = page.getByRole("switch", { name: /Deduct card fees/ });
  await expect(fees).toBeDisabled();
  await expect(fees).toHaveAttribute("aria-checked", "false");
});

test("the old links still open their tabs", async ({ page }) => {
  for (const [path, tab] of [
    ["/policy", "policy"],
    ["/distribution?site=oakridge", "distribution"],
    ["/exceptions", "exceptions"],
    ["/me?id=E204", "me"],
    ["/payroll", "payroll"],
  ] as const) {
    await page.goto(path);
    await expect(page.getByTestId("tool")).toHaveAttribute("data-tab", tab);
  }
  await page.goto("/distribution?site=oakridge");
  await expect(page.getByTestId("distribution")).toHaveAttribute("data-site", "oakridge");
  await page.goto("/me?id=E204");
  await expect(page.getByTestId("statement")).toContainText("Sam Tran");
});

test("the theme toggle switches and remembers", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark theme" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
});

test("how it works and the footer frame the tool", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /A person decides the policy/ })).toBeAttached();
  await expect(page.getByText("Harbour & Co is invented. The machinery is not.", { exact: false })).toBeAttached();
  await expect(page.getByRole("link", { name: "All demos" }).first()).toHaveAttribute("href", "https://demo.tasti.io");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test("nothing overflows sideways on any tab", async ({ page }) => {
  for (const path of ["/", "/policy", "/distribution", "/exceptions", "/me", "/payroll"]) {
    await page.goto(path);
    await expect(page.getByTestId("tool")).toBeVisible();
    await expect(page.getByTestId("skeleton")).toHaveCount(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});
