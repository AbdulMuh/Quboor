import { expect, test } from "@playwright/test";
import { createPublishedPage, randomPhone, signIn, uniqueClientIp } from "./helpers";

let pageId: number;

test.beforeAll(async ({ browser }) => {
  const owner = await browser.newContext();
  await uniqueClientIp(owner);
  await signIn(owner.request, randomPhone());
  pageId = await createPublishedPage(owner.request, { fullName: "E2E Funeral Visitor", janazahAt: "2026-12-20T13:30" });
  await owner.close();
});

test("a visitor sees janazah details, Google Maps directions on Android, and no owner controls", async ({ page }) => {
  await page.goto(`/memorial/${pageId}`);
  await expect(page.getByTestId("text-page-mode")).toHaveText(/funeral/i);
  await expect(page.getByTestId("text-janazah-time")).toContainText("Dec");
  await expect(page.getByTestId("text-janazah-location")).toContainText("Masjid Al-Noor");
  await expect(page.getByTestId("link-janazah-directions")).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/dir\//);
  await expect(page.getByTestId("button-open-mode-switch")).toHaveCount(0);
});

test("directions open Apple Maps on iPhone @ios", async ({ page }) => {
  await page.goto(`/memorial/${pageId}`);
  await expect(page.getByTestId("link-janazah-directions")).toHaveAttribute("href", /^https:\/\/maps\.apple\.com\/\?daddr=/);
});
