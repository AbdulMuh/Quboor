import { expect, test } from "@playwright/test";
import { SEED } from "./helpers";

test("share card PNG renders at 1200×630", async ({ request }) => {
  const res = await request.get(`/api/share/${SEED.yusuf.id}/card.png`);
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toContain("image/png");
  const png = await res.body();
  // PNG IHDR: width and height at bytes 16–23.
  expect(png.readUInt32BE(16)).toBe(1200);
  expect(png.readUInt32BE(20)).toBe(630);
});

test("share link serves WhatsApp preview tags and forwards people to the page", async ({ request }) => {
  const res = await request.get(`/api/share/${SEED.yusuf.id}`);
  expect(res.status()).toBe(200);
  const html = await res.text();
  expect(html).toMatch(/<meta property="og:image" content="[^"]*\/api\/share\/2\/card\.png/);
  expect(html).toContain('property="og:image:type" content="image/png"');
  expect(html).toContain(`/memorial/${SEED.yusuf.id}`);
});

test("share card for a missing page is a 404", async ({ request }) => {
  expect((await request.get("/api/share/999999/card.png")).status()).toBe(404);
});
