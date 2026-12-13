import { expect, test } from "@playwright/test";
import { createPublishedPage, randomPhone, signIn, uniqueClientIp } from "./helpers";

test("owner switches funeral → memorial; same link now shows the memorial with causes", async ({ page, context }) => {
  await uniqueClientIp(context);
  await signIn(context.request, randomPhone());
  const id = await createPublishedPage(context.request, {
    fullName: "E2E Mode Switch",
    causes: [{ name: "Orphan Care Fund", url: "https://www.launchgood.com/campaign/e2e_orphans" }],
  });

  await page.goto(`/memorial/${id}`);
  await expect(page.getByTestId("section-janazah")).toBeVisible();
  await page.getByTestId("button-open-mode-switch").click();
  await page.getByTestId("button-confirm-mode-switch").click();

  await page.reload();
  await expect(page.getByTestId("text-page-mode")).toHaveText(/memorial/i);
  await expect(page.getByTestId("section-janazah")).toHaveCount(0);
  await expect(page.getByTestId("link-cause-0")).toHaveAttribute("href", "https://www.launchgood.com/campaign/e2e_orphans");
  await expect(page.getByTestId("link-cause-0")).toHaveAttribute("rel", /noopener/);
});

test("the server only lets the owner change a page; everyone else gets 404", async ({ browser }) => {
  const owner = await browser.newContext();
  await uniqueClientIp(owner);
  await signIn(owner.request, randomPhone());
  const draft = await owner.request.post("/api/memorials", { data: { fullName: "E2E Private Draft", pronoun: "female" } });
  const { id: draftId } = (await draft.json()) as { id: number };
  const liveId = await createPublishedPage(owner.request, { fullName: "E2E Owned Page" });

  const stranger = await browser.newContext();
  await uniqueClientIp(stranger);
  await signIn(stranger.request, randomPhone());
  const anon = await browser.newContext();

  for (const ctx of [stranger, anon]) {
    expect((await ctx.request.get(`/api/memorials/${draftId}`)).status(), "unpublished draft").toBe(404);
    expect((await ctx.request.patch(`/api/memorials/${liveId}`, { data: { fullName: "Hacked" } })).status()).not.toBe(200);
    expect((await ctx.request.post(`/api/memorials/${liveId}/switch-mode`)).status()).not.toBe(200);
    expect((await ctx.request.delete(`/api/memorials/${liveId}`)).status()).not.toBe(200);
  }
  // The published page itself stays public and unchanged.
  const page = await (await anon.request.get(`/api/memorials/${liveId}`)).json();
  expect(page.fullName).toBe("E2E Owned Page");
  expect(page.mode).toBe("funeral");
  // Phone numbers are never returned.
  expect(JSON.stringify(page)).not.toMatch(/555|phone:/);

  await Promise.all([owner.close(), stranger.close(), anon.close()]);
});
