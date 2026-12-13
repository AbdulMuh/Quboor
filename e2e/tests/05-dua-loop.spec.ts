import { expect, test } from "@playwright/test";
import { SEED } from "./helpers";
import { makeDua } from "./helpers";

test("dua loop: Arabic dua, Ameen, then a gentle offer to give in their name", async ({ page }) => {
  await page.goto(`/memorial/${SEED.yusuf.id}`);
  await page.getByTestId("button-make-dua").click();
  await expect(page.getByTestId("text-dua-arabic")).toBeVisible();
  await expect(page.getByTestId("text-dua-translit")).toBeVisible();
  await expect(page.getByTestId("text-dua-meaning")).toBeVisible();
  await page.getByTestId("button-ameen").click();
  await expect(page.getByTestId("status-dua-result")).toContainText("Ameen.");
  await expect(page.getByTestId("status-dua-result")).toContainText("will know someone prayed");
  await expect(page.getByTestId("section-give-after-ameen")).toBeVisible();
  await expect(page.getByTestId("link-give-cause-0")).toHaveAttribute("href", /^https:\/\//);
});

test("one counted dua per device per page per day", async ({ page }) => {
  await page.goto(`/memorial/${SEED.yusuf.id}`);
  await makeDua(page);
  await page.getByTestId("button-dua-done").click();
  await page.getByTestId("button-make-dua").click();
  await page.getByTestId("button-ameen").click();
  await expect(page.getByTestId("status-dua-result")).not.toContainText("will know someone prayed");
});

test("dua API rejects an unknown source", async ({ request }) => {
  const res = await request.post(`/api/memorials/${SEED.yusuf.id}/dua`, {
    data: { deviceId: "e2e-bad-source-device", source: "elsewhere" },
  });
  expect(res.status()).toBe(400);
});
