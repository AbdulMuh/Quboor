import { Router, type IRouter } from "express";
import {
  GetCreatorSessionResponse,
  GetReviewerSessionResponse,
  SignInCreatorBody,
  SignInCreatorResponse,
  SignInReviewerBody,
  SignInReviewerResponse,
  SignOutCreatorResponse,
  SignOutReviewerResponse,
} from "@workspace/api-zod";
import {
  clearCreatorSessionCookie,
  clearReviewerSessionCookie,
  readCreatorSession,
  readReviewerSession,
  setCreatorSessionCookie,
  setReviewerSessionCookie,
} from "../lib/session";

const router: IRouter = Router();

const REVIEWER_ACCESS_CODE =
  process.env.REVIEWER_ACCESS_CODE?.trim() || "quboor-review";

router.get("/session", (req, res): void => {
  const session = readCreatorSession(req);
  res.json(GetCreatorSessionResponse.parse(session));
});

router.post("/session", (req, res): void => {
  const parsed = SignInCreatorBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const session = setCreatorSessionCookie(
    res,
    parsed.data.name,
    parsed.data.email,
  );
  res.json(SignInCreatorResponse.parse(session));
});

router.delete("/session", (_req, res): void => {
  const session = clearCreatorSessionCookie(res);
  res.json(SignOutCreatorResponse.parse(session));
});

router.get("/reviewer/session", (req, res): void => {
  const session = readReviewerSession(req);
  res.json(GetReviewerSessionResponse.parse(session));
});

router.post("/reviewer/session", (req, res): void => {
  const parsed = SignInReviewerBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  if (parsed.data.accessCode.trim() !== REVIEWER_ACCESS_CODE) {
    res.status(401).json({
      error: "That reviewer access code doesn't match. Please check and try again.",
    });
    return;
  }

  const session = setReviewerSessionCookie(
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
