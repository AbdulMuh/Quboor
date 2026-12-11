import { pool } from "@workspace/db";
import { logger } from "./lib/logger";
import { resetAndSeed } from "./lib/seed";

resetAndSeed()
  .then(() => logger.info("Database reset and seeded with the demo data."))
  .catch((err) => {
    logger.error({ err }, "Seed reset failed");
    process.exitCode = 1;
  })
  .finally(() => pool.end());
