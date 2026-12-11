import { timingSafeEqual } from "node:crypto";
import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, memorialManagersTable, memorialsTable, usersTable } from "@workspace/db";
import {
  RequestCodeBody,
  RequestCodeResponse,
  VerifyCodeBody,
  VerifyCodeResponse,
} from "@workspace/api-zod";
import { clearDraftIds, readDraftIds, setCreatorSessionCookie } from "../lib/session";
import { SlidingWindowLimiter, clientIp } from "../lib/rateLimit";
import { logger } from "../lib/logger";

const router: IRouter = Router();

/**
 * TEST MODE: there is no SMS provider yet (roadmap: Twilio Verify / Firebase Auth).
 * Any phone number can sign in with AUTH_TEST_CODE (default 123456). That means
 * anyone can sign in as any number. Fine for the demo with seeded data, NOT fine
 * for real families. Replace before launch.
 */
const TEST_CODE = process.env.AUTH_TEST_CODE?.trim() || "123456";
const TEST_MODE = true;

const requestByIp = new SlidingWindowLimiter(10 * 60_000, 10);
const requestByPhone = new SlidingWindowLimiter(10 * 60_000, 5);
const verifyByIp = new SlidingWindowLimiter(10 * 60_000, 20);
const verifyByPhone = new SlidingWindowLimiter(10 * 60_000, 10);

/** "+1 (555) 123-4567" -> "+15551234567". Null if it doesn't look like a phone number. */
export function normalizePhone(raw: string): string | null {
  const cleaned = raw.replace(/[\s().-]/g, "");
  const digits = cleaned.startsWith("+") ? cleaned.slice(1) : cleaned;
  if (!/^\d{7,15}$/.test(digits)) return null;
  return `+${digits}`;
}

function codesMatch(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

router.post("/auth/request-code", (req, res): void => {
  const parsed = RequestCodeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid phone number." });
    return;
  }
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({
      error: "That phone number doesn't look right. Include your country code, e.g. +1 555 123 4567.",
    });
    return;
  }
  if (!requestByIp.take(clientIp(req)) || !requestByPhone.take(phone)) {
    res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
    return;
  }
  // Real SMS delivery goes here later. In test mode nothing is sent.
  res.json(RequestCodeResponse.parse({ sent: true, testMode: TEST_MODE }));
});

router.post("/auth/verify-code", async (req, res): Promise<void> => {
  const parsed = VerifyCodeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter your phone number and the code." });
    return;
  }
  const phone = normalizePhone(parsed.data.phone);
  if (!phone) {
    res.status(400).json({ error: "That phone number doesn't look right." });
    return;
  }
  if (!verifyByIp.take(clientIp(req)) || !verifyByPhone.take(phone)) {
    res.status(429).json({ error: "Too many attempts. Please wait a few minutes and try again." });
    return;
  }
  if (!codesMatch(parsed.data.code.trim(), TEST_CODE)) {
    res.status(401).json({ error: "That code doesn't match. Please check and try again." });
    return;
  }

  const name = parsed.data.name?.trim() ?? "";

  // Find or create the user.
  await db.insert(usersTable).values({ phone, name }).onConflictDoNothing();
  let [user] = await db.select().from(usersTable).where(eq(usersTable.phone, phone));
  if (!user) {
    res.status(500).json({ error: "We couldn't sign you in. Please try again." });
    return;
  }
  if (!user.name && name) {
    [user] = await db.update(usersTable).set({ name }).where(eq(usersTable.id, user.id)).returning();
  }

  // Claim drafts started on this device before signing in (sign-in is last, at Share).
  const draftIds = readDraftIds(req);
  for (const memorialId of draftIds) {
    try {
      const [mem] = await db
        .select({ id: memorialsTable.id })
        .from(memorialsTable)
        .where(eq(memorialsTable.id, memorialId));
      if (!mem) continue;
      const [existingManager] = await db
        .select({ userId: memorialManagersTable.userId })
        .from(memorialManagersTable)
        .where(eq(memorialManagersTable.memorialId, memorialId))
        .limit(1);
      if (existingManager) continue; // already claimed by someone
      await db
        .insert(memorialManagersTable)
        .values({ memorialId, userId: user.id, role: "owner" })
        .onConflictDoNothing();
      await db
        .update(memorialsTable)
        .set({
          creatorName: sql`CASE WHEN ${memorialsTable.creatorName} = '' THEN ${user.name} ELSE ${memorialsTable.creatorName} END`,
          updatedBy: user.name || null,
        })
        .where(eq(memorialsTable.id, memorialId));
    } catch (err) {
      logger.warn({ err, memorialId }, "Failed to claim draft");
    }
  }
  if (draftIds.length > 0) clearDraftIds(res);

  const session = setCreatorSessionCookie(req, res, {
    id: user.id,
    name: user.name,
    phone: user.phone,
  });
  res.json(VerifyCodeResponse.parse(session));
});

export default router;
