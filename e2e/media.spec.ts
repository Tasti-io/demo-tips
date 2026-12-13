/**
 * Captures the README images and the social card from the running app. Real captures
 * only: `npm run media` builds, serves and photographs the page, driving it the way a
 * manager would. Skipped in the normal e2e run.
 */
import { expect, type Page, test } from "@playwright/test";

test.skip(!process.env.MEDIA, "set MEDIA=1 (npm run media) to capture");
test.describe.configure({ mode: "serial" });

const OUT = "docs/media";

async function open(page: Page, path: string, theme: "light" | "dark") {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
  await page.goto(path);
  await expect(page.getByTestId("tool")).toBeVisible();
  await expect(page.getByTestId("skeleton")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  // Element captures scroll the page; keep the sticky bar from landing on top of them.
  await page.addStyleTag({ content: ".topbar{position:static !important}" });
  await page.waitForTimeout(400);
}

/** Decide everything as suggested (and $0 cash), then have every manager sign. */
async function closeTheWeek(page: Page) {
  await page.goto("/exceptions");
  const cash = page.locator('[data-kind="no-cash"]');
  await cash.getByLabel(/There was no cash/).check();
  await cash.getByRole("button", { name: "Decide" }).click();
  for (let left = 4; left > 0; left -= 1) {
    await expect(page.locator(".exception")).toHaveCount(left);
    await page.locator(".exception").first().getByRole("button", { name: "Decide" }).click();
  }
  await expect(page.getByTestId("all-decided")).toBeVisible();
  for (const site of ["harbour", "lonsdale", "oakridge", "langley"]) {
    await page.goto(`/distribution?site=${site}`);
    await page
      .getByTestId("sign-off")
      .getByRole("button", { name: /^Sign off as/ })
      .click();
    await expect(page.getByTestId("sign-off")).toHaveAttribute("data-state", "signed");
  }
}

test("desktop captures", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop");

  for (const theme of ["light", "dark"] as const) {
    await open(page, "/", theme);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: `${OUT}/hero-${theme}.png` });
    await page.locator("#tool").screenshot({ path: `${OUT}/week-${theme}.png` });
  }

  await open(page, "/exceptions", "light");
  await page.locator("#tool").screenshot({ path: `${OUT}/exceptions-light.png` });

  await open(page, "/", "light");
  await page.locator("#how").screenshot({ path: `${OUT}/how-it-works-light.png` });

  await closeTheWeek(page);

  await open(page, "/distribution?site=lonsdale", "light");
  await page.getByTestId("people").locator(".person-toggle").first().click();
  await page.waitForTimeout(300);
  await page.locator("#tool").screenshot({ path: `${OUT}/distribution-light.png` });

  await open(page, "/payroll", "dark");
  await page.locator("#tool").screenshot({ path: `${OUT}/payroll-dark.png` });

  await open(page, "/me?id=E102", "light");
  await expect(page.getByTestId("statement")).toBeVisible();
  await page.locator("#tool").screenshot({ path: `${OUT}/me-light.png` });

  // The policy tab with a change in it, so the table of who gains and who loses shows.
  await open(page, "/policy", "light");
  await page.getByRole("switch", { name: "Salaried managers share" }).click();
  await expect(page.getByTestId("movers")).toBeVisible();
  await page.waitForTimeout(300);
  await page.locator("#tool").screenshot({ path: `${OUT}/policy-light.png` });
  await page.getByRole("switch", { name: "Salaried managers share" }).click();

  // Social card, 1200 x 630.
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.evaluate(() => localStorage.clear());
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(400);
  await page.screenshot({ path: "public/og.png" });
});

test("mobile capture", async ({ page }, info) => {
  test.skip(info.project.name !== "mobile");
  await open(page, "/", "light");
  await page.locator("#tool").screenshot({ path: `${OUT}/mobile-light.png` });
  await open(page, "/me", "dark");
  await expect(page.getByTestId("statement")).toBeVisible();
  await page.locator("#tool").screenshot({ path: `${OUT}/mobile-dark.png` });
});
