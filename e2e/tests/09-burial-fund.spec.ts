import { expect, test } from "@playwright/test";
import { createPublishedPage, mockLaunchGood, randomPhone, signIn, uniqueClientIp } from "./helpers";

const FUND_URL = "https://www.launchgood.com/campaign/e2e_burial_costs";

test.beforeEach(async ({ context }) => uniqueClientIp(context));

test("family can attach a burial fund from LaunchGood while creating, and it shows in the preview", async ({ page }) => {
  await mockLaunchGood(page);
  await page.goto("/create");
  await page.getByTestId("input-fullname").fill(`E2E Burial ${Date.now().toString(36)}`);
  await page.getByTestId("input-janazah-location").fill("Masjid Al-Noor, 12 Garden Road");

  await page.getByTestId("button-add-burial-fund").click();
  await page.getByTestId("panel-burial-fund").getByTestId("button-cause-suggestion-burial").click();
  await page.getByTestId("button-add-launchgood-e2e-well").click();
  await expect(page.getByTestId("input-burial-fund-name")).toHaveValue("Water Well in His Name");
  await expect(page.getByTestId("input-burial-fund-url")).toHaveValue(/^https:\/\/www\.launchgood\.com\//);

  // Steps 2–4 are optional; step 5 is the preview (funeral mode).
  for (let i = 0; i < 4; i += 1) await page.getByTestId("button-next").click();
  await expect(page.getByTestId("section-burial-fund")).toBeVisible();
  await expect(page.getByTestId("text-burial-fund-name")).toHaveText("Water Well in His Name");
});

test("burial fund shows in funeral and memorial mode; bad links are refused; Get updates is honest", async ({ browser, page }) => {
  const owner = await browser.newContext();
  await uniqueClientIp(owner);
  await signIn(owner.request, randomPhone());
  const id = await createPublishedPage(owner.request, { fullName: "E2E Burial Fund", janazahAt: null });

  // Server only accepts http(s) links.
  const bad = await owner.request.patch(`/api/memorials/${id}`, { data: { burialFundUrl: "javascript:alert(1)" } });
  expect(bad.status()).toBe(400);

  const ok = await owner.request.patch(`/api/memorials/${id}`, {
    data: { burialFundName: "Help with his burial costs", burialFundUrl: FUND_URL },
  });
  expect(ok.ok(), await ok.text()).toBeTruthy();

  // Funeral mode: fund card + the honest "Get updates" placeholder.
  await page.goto(`/memorial/${id}`);
  await expect(page.getByTestId("text-burial-fund-name")).toHaveText("Help with his burial costs");
  const link = page.getByTestId("link-burial-fund");
  await expect(link).toHaveAttribute("href", FUND_URL);
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", /noopener/);
  await expect(page.getByTestId("text-burial-fund-host")).toHaveText("Opens launchgood.com");
  await page.getByTestId("button-get-updates").click();
  await expect(page.getByTestId("text-get-updates")).toContainText(/coming soon/i);

  // Memorial mode: the fund stays on the same link.
  expect((await owner.request.post(`/api/memorials/${id}/switch-mode`)).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByTestId("text-page-mode")).toHaveText(/memorial/i);
  await expect(page.getByTestId("section-burial-fund")).toBeVisible();
  await expect(page.getByTestId("button-get-updates")).toHaveCount(0);

  // Clearing the link removes the section.
  expect((await owner.request.patch(`/api/memorials/${id}`, { data: { burialFundUrl: null } })).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByTestId("text-memorial-name")).toBeVisible();
  await expect(page.getByTestId("section-burial-fund")).toHaveCount(0);
  await owner.close();
});
