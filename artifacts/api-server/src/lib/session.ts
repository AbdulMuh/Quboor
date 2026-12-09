import type { Request, Response } from "express";

export const CREATOR_COOKIE = "quboor_creator";

export interface CreatorSessionData {
  authenticated: boolean;
  name: string | null;
  email: string | null;
}

export function readCreatorSession(req: Request): CreatorSessionData {
  const raw = req.cookies?.[CREATOR_COOKIE];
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

export function setCreatorSessionCookie(
  res: Response,
  name: string,
  email: string,
): CreatorSessionData {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();
  res.cookie(
    CREATOR_COOKIE,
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

export function clearCreatorSessionCookie(res: Response): CreatorSessionData {
  res.clearCookie(CREATOR_COOKIE, { path: "/" });
  return { authenticated: false, name: null, email: null };
}
