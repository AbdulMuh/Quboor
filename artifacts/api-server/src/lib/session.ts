import type { Request, Response } from "express";
import { createHmac } from "node:crypto";

export const CREATOR_COOKIE = "quboor_creator";
const CREATOR_NAME = "Family";

export interface SessionData {
  authenticated: boolean;
  name: string | null;
  ownerId: string | null;
  phoneLast4: string | null;
}

export type CreatorSessionData = SessionData;

export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required for creator sessions.");
  return secret;
}

export function normalizeCreatorPhone(value: string): string | null {
  const compact = value.trim().replace(/[()\s.-]/g, "");
  if (/^\d{10}$/.test(compact)) return `+1${compact}`;
  if (/^1\d{10}$/.test(compact)) return `+${compact}`;
  if (/^\+[1-9]\d{7,14}$/.test(compact)) return compact;
  return null;
}

/** Stable owner id for a normalised phone number. Depends on SESSION_SECRET. */
export function ownerIdForPhone(phone: string): string {
  const digest = createHmac("sha256", getSessionSecret()).update(phone).digest("hex");
  return `phone:${digest}`;
}

function emptySession(): SessionData {
  return { authenticated: false, name: null, ownerId: null, phoneLast4: null };
}

export function publicCreatorSession(session: SessionData) {
  return {
    authenticated: session.authenticated,
    name: session.name,
    phoneLast4: session.phoneLast4,
  };
}

function readNamedSession(req: Request, cookieName: string): SessionData {
  const raw = req.signedCookies?.[cookieName];
  if (!raw || typeof raw !== "string") {
    return emptySession();
  }
  try {
    const parsed = JSON.parse(raw) as { name?: unknown; ownerId?: unknown; phoneLast4?: unknown };
    if (
      typeof parsed.name === "string" &&
      parsed.name.trim().length > 0 &&
      typeof parsed.ownerId === "string" &&
      parsed.ownerId.startsWith("phone:") &&
      typeof parsed.phoneLast4 === "string" &&
      /^\d{4}$/.test(parsed.phoneLast4)
    ) {
      return {
        authenticated: true,
        name: parsed.name.trim(),
        ownerId: parsed.ownerId,
        phoneLast4: parsed.phoneLast4,
      };
    }
  } catch {
    // ignore malformed cookie
  }
  return emptySession();
}

export function setCreatorSessionCookie(
  res: Response,
  phone: string,
): CreatorSessionData {
  const ownerId = ownerIdForPhone(phone);
  const phoneLast4 = phone.slice(-4);
  const session: CreatorSessionData = {
    authenticated: true,
    name: CREATOR_NAME,
    ownerId,
    phoneLast4,
  };
  res.cookie(
    CREATOR_COOKIE,
    JSON.stringify({ name: session.name, ownerId, phoneLast4 }),
    {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60 * 1000,
      secure: process.env.NODE_ENV === "production",
      signed: true,
    },
  );
  return session;
}

export function readCreatorSession(req: Request): CreatorSessionData {
  return readNamedSession(req, CREATOR_COOKIE);
}

export function clearCreatorSessionCookie(res: Response): CreatorSessionData {
  res.clearCookie(CREATOR_COOKIE, {
    path: "/",
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
  });
  return emptySession();
}
