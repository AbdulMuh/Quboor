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
test("the home page lists no memorials and no counts", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByTestId("section-near-you")).toBeVisible();
  await expect(page.getByTestId("link-hero-browse")).toHaveCount(0);
  await expect(page.getByTestId("text-published-count")).toHaveCount(0);
  await expect(page.locator('[data-testid^="card-memorial-"]')).toHaveCount(0);
});

// The "Near you" janazahs are placeholder demo data; judges click around, so nothing may dead-end.
test("home page: start a page, janazah directions, and the cemetery button all work", async ({ page }) => {
  await page.goto("/");
  await page.getByTestId("row-janazah-0").click();
  await expect(page.getByTestId("link-janazah-directions-0")).toHaveAttribute("href", /^https:\/\/(maps\.apple\.com|www\.google\.com\/maps)\//);
  await page.getByTestId("link-home-nearby").click();
  await expect(page.getByTestId("text-nearby-note")).toBeVisible();
  await page.getByTestId("link-hero-create").click();
  await expect(page).toHaveURL(/\/create$/);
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
