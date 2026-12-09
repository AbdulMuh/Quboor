import { Router, type IRouter } from "express";
import healthRouter from "./health";
import sessionRouter from "./session";
import memorialsRouter from "./memorials";
import moderationRouter from "./moderation";
import storageRouter from "./storage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(sessionRouter);
router.use(memorialsRouter);
router.use(moderationRouter);
router.use(storageRouter);

export default router;
