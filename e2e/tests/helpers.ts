import { expect, type APIRequestContext, type BrowserContext, type Page } from "@playwright/test";

/** Seeded pages (ids are stable: the seed restarts identities). */
export const SEED = {
  amina: { id: 1, name: "Amina Al-Mansoor" }, // owned by the demo family phone
  yusuf: { id: 2, name: "Dr. Yusuf Ibrahim" },
} as const;

export const DEMO_CODE = "123456";

/** A fresh, valid-looking phone number per call, so tests never share an owner. */
export function randomPhone() {
  const n = Math.floor(Math.random() * 9_000_000) + 1_000_000;
  return `(555) ${String(n).slice(0, 3)}-${String(n).slice(3)}`;
}

/**
 * Sign-in is rate limited per IP. Give every browser context its own fake client IP
 * (the API trusts one proxy hop) so repeated local runs never hit the limit.
 */
export async function uniqueClientIp(context: BrowserContext) {
  const ip = `10.${rand(255)}.${rand(255)}.${rand(254) + 1}`;
  await context.setExtraHTTPHeaders({ "X-Forwarded-For": ip });
}
const rand = (n: number) => Math.floor(Math.random() * n);

/** Sign a browser context (or bare request context) in through the API. */
export async function signIn(request: APIRequestContext, phone: string) {
  const asked = await request.post("/api/auth/request-code", { data: { phone } });
  expect(asked.ok(), await asked.text()).toBeTruthy();
  const verified = await request.post("/api/auth/verify-code", { data: { phone, code: DEMO_CODE } });
  expect(verified.ok(), await verified.text()).toBeTruthy();
}

/** Create and publish a funeral page through the API; returns its id. */
export async function createPublishedPage(
  request: APIRequestContext,
  fields: { fullName: string; janazahLocationName?: string; janazahAt?: string | null; causes?: { name: string; url: string }[] },
) {
  const created = await request.post("/api/memorials", {
    data: { fullName: fields.fullName, pronoun: "male", causes: fields.causes ?? [] },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const { id } = (await created.json()) as { id: number };
  const patched = await request.patch(`/api/memorials/${id}`, {
    data: {
      janazahLocationName: fields.janazahLocationName ?? "Masjid Al-Noor, 12 Garden Road",
      janazahAt: fields.janazahAt === undefined ? "2026-12-20T13:30" : fields.janazahAt,
    },
  });
  expect(patched.ok(), await patched.text()).toBeTruthy();
  const published = await request.post(`/api/memorials/${id}/submit`);
  expect(published.ok(), await published.text()).toBeTruthy();
  return id;
}

/** Mock LaunchGood search in the browser (tests never depend on the real API). */
export async function mockLaunchGood(page: Page) {
  await page.route("**/api/launchgood/campaigns/e2e-well", (route) =>
    route.fulfill({
      json: { tagline: "Clean water for a village, in their name", description: null, descriptionTruncated: false },
    }),
  );
  await page.route("**/api/launchgood/campaigns?*", (route) =>
    route.fulfill({
      json: {
        campaigns: [
          {
            id: "e2e-well",
            name: "Water Well in His Name",
            url: "https://www.launchgood.com/campaign/e2e_water_well",
            imageUrl: null,
            country: "PK",
            tagline: null,
            location: "Tharparkar, Pakistan",
            creatorName: "E2E Relief Trust",
            zakatEligible: true,
          },
        ],
      },
    }),
  );
}

/** Make dua on the page that's open, and wait for "Ameen.". */
export async function makeDua(page: Page) {
  await page.getByTestId("button-make-dua").click();
  await expect(page.getByTestId("text-dua-arabic")).toBeVisible();
  await page.getByTestId("button-ameen").click();
  await expect(page.getByTestId("status-dua-result")).toBeVisible();
}
