import { Router, type IRouter } from "express";
import {
  GetCreatorSessionResponse,
  GetReviewerSessionResponse,
  SignInReviewerBody,
  SignInReviewerResponse,
  SignOutCreatorResponse,
  SignOutReviewerResponse,
} from "@workspace/api-zod";
import { rateLimitByIp } from "../lib/rateLimit";
import {
  clearCreatorSessionCookie,
  clearReviewerSessionCookie,
  readCreatorSession,
  readReviewerSession,
  setReviewerSessionCookie,
} from "../lib/session";

const router: IRouter = Router();

// No built-in default in production: set REVIEWER_ACCESS_CODE or reviewer sign-in is disabled.
const REVIEWER_ACCESS_CODE: string | null =
  process.env.REVIEWER_ACCESS_CODE?.trim() ||
  (process.env.NODE_ENV === "production" ? null : "quboor-review");

const reviewerSignInLimit = rateLimitByIp({ windowMs: 10 * 60_000, max: 10 });

router.get("/session", (req, res): void => {
  const session = readCreatorSession(req);
  res.json(GetCreatorSessionResponse.parse(session));
});

router.delete("/session", (_req, res): void => {
  const session = clearCreatorSessionCookie(res);
  res.json(SignOutCreatorResponse.parse(session));
});

router.get("/reviewer/session", (req, res): void => {
  const session = readReviewerSession(req);
  res.json(GetReviewerSessionResponse.parse(session));
});

router.post("/reviewer/session", reviewerSignInLimit, (req, res): void => {
  const parsed = SignInReviewerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  if (!REVIEWER_ACCESS_CODE) {
    res.status(503).json({ error: "Reviewer sign-in isn't configured on this server." });
    return;
  }

  if (parsed.data.accessCode.trim() !== REVIEWER_ACCESS_CODE) {
    res.status(401).json({
      error: "That reviewer access code doesn't match. Please check and try again.",
    });
    return;
  }

  const session = setReviewerSessionCookie(
    req,
    res,
    parsed.data.name,
    parsed.data.email,
  );
  res.json(SignInReviewerResponse.parse(session));
});

router.delete("/reviewer/session", (_req, res): void => {
  const session = clearReviewerSessionCookie(res);
  res.json(SignOutReviewerResponse.parse(session));
});

export default router;
