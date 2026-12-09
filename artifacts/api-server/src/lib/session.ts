import type { Request, Response } from "express";

export const CREATOR_COOKIE = "quboor_creator";
export const REVIEWER_COOKIE = "quboor_reviewer";

export interface SessionData {
  authenticated: boolean;
  name: string | null;
  email: string | null;
}

export type CreatorSessionData = SessionData;
export type ReviewerSessionData = SessionData;

function readNamedSession(req: Request, cookieName: string): SessionData {
  const raw = req.cookies?.[cookieName];
  if (!raw || typeof raw !== "string") {
    return { authenticated: false, name: null, email: null };
  }
  try {
    const parsed = JSON.parse(raw) as { name?: unknown; email?: unknown };
    if (
      typeof parsed.name === "string" &&
      parsed.name.trim().length > 0 &&
      typeof parsed.email === "string" &&
      parsed.email.trim().length > 0
    ) {
      return {
        authenticated: true,
        name: parsed.name.trim(),
        email: parsed.email.trim().toLowerCase(),
      };
    }
  } catch {
    // ignore malformed cookie
  }
  return { authenticated: false, name: null, email: null };
}

function setNamedSessionCookie(
  res: Response,
  cookieName: string,
  name: string,
  email: string,
): SessionData {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  res.cookie(
    cookieName,
    JSON.stringify({ name: cleanName, email: cleanEmail }),
    {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 30 * 24 * 60 * 60 * 1000,
    },
  );
  return { authenticated: true, name: cleanName, email: cleanEmail };
}

function clearNamedSessionCookie(res: Response, cookieName: string): SessionData {
  res.clearCookie(cookieName, { path: "/" });
  return { authenticated: false, name: null, email: null };
}

export function readCreatorSession(req: Request): CreatorSessionData {
  return readNamedSession(req, CREATOR_COOKIE);
}

export function setCreatorSessionCookie(
  res: Response,
  name: string,
  email: string,
): CreatorSessionData {
  return setNamedSessionCookie(res, CREATOR_COOKIE, name, email);
}

export function clearCreatorSessionCookie(res: Response): CreatorSessionData {
  return clearNamedSessionCookie(res, CREATOR_COOKIE);
}

export function readReviewerSession(req: Request): ReviewerSessionData {
  return readNamedSession(req, REVIEWER_COOKIE);
}

export function setReviewerSessionCookie(
  res: Response,
  name: string,
  email: string,
): ReviewerSessionData {
  return setNamedSessionCookie(res, REVIEWER_COOKIE, name, email);
}

export function clearReviewerSessionCookie(res: Response): ReviewerSessionData {
  return clearNamedSessionCookie(res, REVIEWER_COOKIE);
}
