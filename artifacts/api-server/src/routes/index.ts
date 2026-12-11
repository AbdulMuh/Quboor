import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import sessionRouter from "./session";
import memorialsRouter from "./memorials";
import storageRouter from "./storage";
import shareRouter from "./share";
import eventsRouter from "./events";
import notificationsRouter from "./notifications";
import launchgoodRouter from "./launchgood";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(sessionRouter);
router.use(memorialsRouter);
router.use(storageRouter);
router.use(shareRouter);
router.use(launchgoodRouter);
router.use(eventsRouter);
router.use(notificationsRouter);

export default router;
