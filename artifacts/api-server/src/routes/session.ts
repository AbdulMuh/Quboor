import { Router, type IRouter } from "express";
import {
  GetCreatorSessionResponse,
  SignOutCreatorResponse,
} from "@workspace/api-zod";
import {
  clearCreatorSessionCookie,
  publicCreatorSession,
  readCreatorSession,
} from "../lib/session";

const router: IRouter = Router();

router.get("/session", (req, res): void => {
  const session = readCreatorSession(req);
  res.json(GetCreatorSessionResponse.parse(publicCreatorSession(session)));
});

router.delete("/session", (_req, res): void => {
  const session = clearCreatorSessionCookie(res);
  res.json(SignOutCreatorResponse.parse(publicCreatorSession(session)));
});

export default router;
