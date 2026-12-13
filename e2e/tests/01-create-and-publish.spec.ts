import { expect, test } from "@playwright/test";
import { mockLaunchGood, randomPhone, uniqueClientIp } from "./helpers";

test.beforeEach(async ({ context }) => uniqueClientIp(context));

test("family creates a page signed out, adds a LaunchGood cause, signs in at Publish, and can share the card", async ({ page }) => {
  await mockLaunchGood(page);
  const name = `E2E Abdullah ${Date.now().toString(36)}`;

  await page.goto("/create");

  // Step 1: only name + location are required (janazah time is optional).
  await page.getByTestId("input-fullname").fill(name);
  await page.getByTestId("input-janazah-location").fill("Masjid Al-Noor, 12 Garden Road");
  await page.getByTestId("button-next").click();

  // Steps 2–3: optional.
  await page.getByTestId("button-next").click();
  await page.getByTestId("button-next").click();

  // Step 4: pick a cause by searching LaunchGood (mocked).
  await page.getByTestId("input-launchgood-search").fill("water well");
  // Each result shows where it is, who runs it, and zakat eligibility; details show the tagline.
  await expect(page.getByTestId("text-campaign-meta-e2e-well")).toContainText("Tharparkar, Pakistan");
  await expect(page.getByTestId("text-campaign-meta-e2e-well")).toContainText("by E2E Relief Trust");
  await expect(page.getByTestId("text-campaign-meta-e2e-well")).toContainText(/zakat eligible/i);
  await page.getByTestId("button-campaign-details-e2e-well").click();
  await expect(page.getByTestId("text-campaign-tagline-e2e-well")).toHaveText("Clean water for a village, in their name");
  await page.getByTestId("button-add-launchgood-e2e-well").click();
  await expect(page.getByTestId("input-cause-name-0")).toHaveValue("Water Well in His Name");
  await page.getByTestId("button-next").click();

  // Step 5 preview → step 6 publish with phone + demo code.
  await page.getByTestId("button-next").click();
  await page.getByTestId("input-signin-phone").fill(randomPhone());
  await page.getByTestId("button-request-code").click();
  await page.getByTestId("input-signin-code").fill("123456");
  await page.getByTestId("button-signin").click();

  await expect(page.getByTestId("status-published")).toBeVisible();
  await expect(page.getByTestId("panel-share-memorial")).toBeVisible();
  // The card (with QR) is the primary share action, and its preview image loads.
  await expect(page.getByTestId("button-share-card")).toBeVisible();
  await expect(page.getByTestId("img-share-card")).toBeVisible();
  await expect(page.getByTestId("link-share-whatsapp")).toHaveAttribute("href", /^https:\/\/wa\.me\/\?text=/);

  // The live page shows the funeral details, with the time "to be confirmed".
  await page.getByTestId("link-view-live").click();
  await expect(page.getByTestId("text-memorial-name")).toHaveText(name);
  await expect(page.getByTestId("text-janazah-time-tbc")).toBeVisible();
});

test("publishing needs a name and a janazah location", async ({ page }) => {
  await page.goto("/create");
  await page.getByTestId("input-fullname").fill("E2E Missing Location");
  await page.getByTestId("button-next").click();
  await expect(page.getByTestId("text-required-intake-error")).toContainText("janazah location");
});
