import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { logger } from "./logger";

export const CREATOR_COOKIE = "quboor_creator";
export const REVIEWER_COOKIE = "quboor_reviewer";
// Ids of drafts started on this device before the creator has signed in.
export const DRAFTS_COOKIE = "quboor_drafts";

const THIRTY_DAYS = 30 * 24 * 60 * 60 * 1000;

/**
 * Cookies are signed (HMAC), so they cannot be forged or edited client-side.
 * Set SESSION_SECRET in production. Without it a random per-process secret is
 * used: everyone is signed out on each restart (safe, but annoying).
 */
let cachedSecret: string | undefined;
export function getSessionSecret(): string {
  if (cachedSecret) return cachedSecret;
  let secret = process.env.SESSION_SECRET?.trim();
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      logger.warn(
        "SESSION_SECRET is not set: using a random secret. Sessions reset on every restart. Set SESSION_SECRET.",
      );
      secret = randomBytes(32).toString("hex");
    } else {
      secret = "quboor-dev-only-secret";
    }
  }
  cachedSecret = secret;
  return secret;
}

export interface CreatorSessionData {
  authenticated: boolean;
  name: string | null;
  phone: string | null;
  /** Internal. Not part of the API response (zod strips it). */
  userId: number | null;
}

export interface ReviewerSessionData {
  authenticated: boolean;
  name: string | null;
  email: string | null;
}

const cookieOptions = (req: Request) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
  signed: true,
  secure: req.secure,
  maxAge: THIRTY_DAYS,
});

function readSigned(req: Request, name: string): unknown {
  const raw = req.signedCookies?.[name];
  if (!raw || typeof raw !== "string") return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// ---- creators / managers -------------------------------------------------

export function readCreatorSession(req: Request): CreatorSessionData {
  const none = { authenticated: false, name: null, phone: null, userId: null };
  const p = readSigned(req, CREATOR_COOKIE) as {
    userId?: unknown;
    name?: unknown;
    phone?: unknown;
  } | null;
  if (!p || typeof p.userId !== "number" || typeof p.phone !== "string") return none;
  return {
    authenticated: true,
    userId: p.userId,
    name: typeof p.name === "string" && p.name.trim() ? p.name.trim() : null,
    phone: p.phone,
  };
}

export function setCreatorSessionCookie(
  req: Request,
  res: Response,
  user: { id: number; name: string; phone: string },
): CreatorSessionData {
  res.cookie(
    CREATOR_COOKIE,
    JSON.stringify({ userId: user.id, name: user.name, phone: user.phone }),
    cookieOptions(req),
  );
  return {
    authenticated: true,
    userId: user.id,
    name: user.name.trim() || null,
    phone: user.phone,
  };
}

export function clearCreatorSessionCookie(res: Response): CreatorSessionData {
  res.clearCookie(CREATOR_COOKIE, { path: "/" });
  return { authenticated: false, name: null, phone: null, userId: null };
}

// ---- anonymous drafts (sign-in happens last, at Share) -------------------

export function readDraftIds(req: Request): number[] {
  const p = readSigned(req, DRAFTS_COOKIE);
  if (!Array.isArray(p)) return [];
  return p.filter((n): n is number => Number.isInteger(n)).slice(0, 10);
}

export function addDraftId(req: Request, res: Response, id: number): void {
  const ids = [...new Set([...readDraftIds(req), id])].slice(-10);
  res.cookie(DRAFTS_COOKIE, JSON.stringify(ids), cookieOptions(req));
}

export function clearDraftIds(res: Response): void {
  res.clearCookie(DRAFTS_COOKIE, { path: "/" });
}

// ---- reviewers -----------------------------------------------------------

export function readReviewerSession(req: Request): ReviewerSessionData {
  const none = { authenticated: false, name: null, email: null };
  const p = readSigned(req, REVIEWER_COOKIE) as { name?: unknown; email?: unknown } | null;
  if (
    p &&
    typeof p.name === "string" &&
    p.name.trim() &&
    typeof p.email === "string" &&
    p.email.trim()
  ) {
    return { authenticated: true, name: p.name.trim(), email: p.email.trim().toLowerCase() };
  }
  return none;
}

export function setReviewerSessionCookie(
  req: Request,
  res: Response,
  name: string,
  email: string,
): ReviewerSessionData {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  res.cookie(
    REVIEWER_COOKIE,
    JSON.stringify({ name: cleanName, email: cleanEmail }),
    cookieOptions(req),
  );
  return { authenticated: true, name: cleanName, email: cleanEmail };
}

export function clearReviewerSessionCookie(res: Response): ReviewerSessionData {
  res.clearCookie(REVIEWER_COOKIE, { path: "/" });
  return { authenticated: false, name: null, email: null };
}
