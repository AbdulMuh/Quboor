import { expect, test } from "@playwright/test";
import { SEED } from "./helpers";

// Product rule (CLAUDE.md): somber, not social. No public numbers.
test("a memorial page shows no public dua count", async ({ page }) => {
  await page.goto(`/memorial/${SEED.amina.id}`);
  await expect(page.getByTestId("text-memorial-name")).toBeVisible();
  await expect(page.locator("body")).not.toContainText(/\b\d+\s+(duas?|prayers?)\b/i);
  await expect(page.locator("body")).not.toContainText(/people (have )?(made dua|prayed)/i);
});

// Product rule: no browsing strangers' memorials and no "N memorials" stats on the home page.
// pages/home.tsx still has both (Engineer B's file). Remove `.fixme` once it's updated.
test.fixme("the home page lists no memorials and no counts", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("link-hero-browse")).toHaveCount(0);
  await expect(page.getByTestId("text-published-count")).toHaveCount(0);
  await expect(page.locator('[data-testid^="card-memorial-"]')).toHaveCount(0);
});

for (const path of ["/", "/create", `/memorial/${SEED.amina.id}`, "/my-memorials"]) {
  test(`no sideways scrolling on a phone: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
}
