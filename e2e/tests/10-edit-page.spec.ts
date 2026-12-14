import { expect, test } from "@playwright/test";
import { createPublishedPage, randomPhone, signIn, uniqueClientIp } from "./helpers";

test.beforeEach(async ({ context }) => uniqueClientIp(context));

test("owner edits a live page from the page itself; changes save live and Done returns to it", async ({ page }) => {
  await signIn(page.request, randomPhone());
  const id = await createPublishedPage(page.request, { fullName: "E2E Edit Before", janazahAt: null });

  await page.goto(`/memorial/${id}`);
  await page.getByTestId("link-edit-page").click();
  await expect(page).toHaveURL(new RegExp(`/create/${id}$`));
  await expect(page.getByTestId("text-create-heading")).toHaveText(/edit memorial/i);
  await expect(page.getByTestId("input-fullname")).toHaveValue("E2E Edit Before");

  // A live page is never saved without its required fields.
  await page.getByTestId("input-janazah-location").fill("");
  await expect(page.getByTestId("status-autosave")).toContainText(/add their name and janazah location/i);
  await expect(page.getByTestId("button-done-editing")).toBeDisabled();

  await page.getByTestId("input-janazah-location").fill("Masjid Al-Rahma, 4 Hill Street");
  await page.getByTestId("input-fullname").fill("E2E Edit After");
  await page.getByTestId("input-janazah-at").fill("2026-12-21T14:15");
  await expect(page.getByTestId("status-autosave")).toContainText(/live page is updated/i);

  await page.getByTestId("button-done-editing").click();
  await expect(page).toHaveURL(new RegExp(`/memorial/${id}$`));
  await expect(page.getByTestId("text-memorial-name")).toHaveText("E2E Edit After");
  await expect(page.getByTestId("text-janazah-location")).toContainText("Masjid Al-Rahma");
  await expect(page.getByTestId("text-janazah-time")).toContainText("Dec");
});

test("My Memorials links to Edit page; visitors never see an edit button", async ({ browser, page }) => {
  await signIn(page.request, randomPhone());
  const id = await createPublishedPage(page.request, { fullName: "E2E Edit From List" });

  await page.goto("/my-memorials");
  await page.getByTestId(`link-edit-page-${id}`).click();
  await expect(page).toHaveURL(new RegExp(`/create/${id}$`));
  await expect(page.getByTestId("input-fullname")).toHaveValue("E2E Edit From List");

  const visitor = await browser.newContext();
  await uniqueClientIp(visitor);
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(`/memorial/${id}`);
  await expect(visitorPage.getByTestId("text-memorial-name")).toHaveText("E2E Edit From List");
  await expect(visitorPage.getByTestId("link-edit-page")).toHaveCount(0);
  await visitor.close();
});
