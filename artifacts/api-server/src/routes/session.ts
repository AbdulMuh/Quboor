import { Router, type IRouter } from "express";
import {
  GetCreatorSessionResponse,
  SignInCreatorBody,
  SignInCreatorResponse,
  SignOutCreatorResponse,
} from "@workspace/api-zod";
import {
  clearCreatorSessionCookie,
  readCreatorSession,
  setCreatorSessionCookie,
} from "../lib/session";

const router: IRouter = Router();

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

export default router;
