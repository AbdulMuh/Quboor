import { expect, test } from "@playwright/test";
import { makeDua, SEED, signIn, uniqueClientIp } from "./helpers";
import { FAMILY_PHONE } from "../env";

test("a visitor's dua reaches the family's phone within seconds (the demo's peak)", async ({ browser }) => {
  // Family phone: signed in as the demo number, which the seed makes Amina's owner.
  const family = await browser.newContext();
  await uniqueClientIp(family);
  await signIn(family.request, FAMILY_PHONE);
  await family.request.post("/api/notifications/read", { data: {} }); // start from zero unread
  const familyPage = await family.newPage();
  await familyPage.goto("/my-memorials");
  await expect(familyPage.getByTestId("button-notifications")).toBeVisible();
  await expect(familyPage.getByTestId("badge-notifications-unread")).toHaveCount(0);

  // A visitor on another phone makes dua for Amina.
  const visitor = await browser.newContext();
  const visitorPage = await visitor.newPage();
  await visitorPage.goto(`/memorial/${SEED.amina.id}`);
  await makeDua(visitorPage);

  // The family's bell lights up (polls every 4 s) and the activity is listed.
  await expect(familyPage.getByTestId("badge-notifications-unread")).toBeVisible({ timeout: 10_000 });
  await familyPage.getByTestId("button-notifications").click();
  await expect(familyPage.getByRole("dialog").getByTestId("list-notifications")).toContainText(SEED.amina.name);
  // My Memorials also lists it under "Recent duas".
  await expect(familyPage.getByTestId("section-recent-duas")).toContainText(SEED.amina.name);
  // Opening the bell marks everything read.
  await expect(familyPage.getByTestId("badge-notifications-unread")).toHaveCount(0);

  await Promise.all([family.close(), visitor.close()]);
});

test("notifications are private to the page's owner", async ({ browser }) => {
  const anon = await browser.newContext();
  const feed = await (await anon.request.get("/api/notifications")).json();
  expect(feed.items).toEqual([]);
  expect((await anon.request.post("/api/notifications/read", { data: {} })).status()).toBe(401);
  await anon.close();
});
