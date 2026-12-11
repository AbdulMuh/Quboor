import { Router, type IRouter } from "express";
import {
  RequestCreatorCodeBody,
  RequestCreatorCodeResponse,
  VerifyCreatorCodeBody,
  VerifyCreatorCodeResponse,
} from "@workspace/api-zod";
import {
  normalizeCreatorPhone,
  publicCreatorSession,
  setCreatorSessionCookie,
} from "../lib/session";
import { rateLimitByIp } from "../lib/rateLimit";

const router: IRouter = Router();
const DEMO_CODE = "123456";
const signInLimit = rateLimitByIp({ windowMs: 10 * 60_000, max: 20 });

router.post("/auth/request-code", signInLimit, (req, res): void => {
  const parsed = RequestCreatorCodeBody.safeParse(req.body);
  if (!parsed.success || !normalizeCreatorPhone(parsed.data.phone)) {
    res.status(400).json({ error: "Enter a valid phone number." });
    return;
  }

  res.json(
    RequestCreatorCodeResponse.parse({
      message: "Demo mode: no SMS is sent. Use the code shown below.",
      demoCode: DEMO_CODE,
    }),
  );
});

router.post("/auth/verify-code", signInLimit, (req, res): void => {
  const parsed = VerifyCreatorCodeBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Enter your phone number and six-digit code." });
    return;
  }

  const phone = normalizeCreatorPhone(parsed.data.phone);
  if (!phone || parsed.data.code !== DEMO_CODE) {
    res.status(400).json({ error: "That phone number or code is not valid." });
    return;
  }

  const session = setCreatorSessionCookie(res, phone);
  res.json(
    VerifyCreatorCodeResponse.parse(publicCreatorSession(session)),
  );
});

export default router;
