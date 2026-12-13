/**
 * Shared settings for the e2e run. Tests use their OWN database (`<your db>_e2e`) so
 * running them never wipes your dev data, and their own ports so they don't collide
 * with servers you already have open (8080 / 5173).
 */
import fs from "node:fs";
import path from "node:path";

export const ROOT = path.resolve(import.meta.dirname, "..");

/** Values from the repo-root .env, without overriding what the shell already set. */
function readDotEnv(): Record<string, string> {
  const file = path.join(ROOT, ".env");
  if (!fs.existsSync(file)) return {};
  const out: Record<string, string> = {};
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
  return out;
}

const dotenv = readDotEnv();
const env = (k: string) => process.env[k] ?? dotenv[k];

function e2eDatabaseUrl(): string {
  const explicit = env("E2E_DATABASE_URL");
  if (explicit) return explicit;
  const base = env("DATABASE_URL");
  if (!base) throw new Error("Set E2E_DATABASE_URL (or DATABASE_URL in .env) to run e2e tests.");
  const url = new URL(base);
  url.pathname = `${url.pathname.replace(/^\//, "") || "postgres"}_e2e`.replace(/^/, "/");
  return url.toString();
}

export const API_PORT = Number(env("E2E_API_PORT") ?? 8091);
export const WEB_PORT = Number(env("E2E_WEB_PORT") ?? 5191);
export const BASE_URL = `http://localhost:${WEB_PORT}`;
export const DATABASE_URL = e2eDatabaseUrl();
export const SESSION_SECRET = "e2e-session-secret-not-for-production";
export const FAMILY_PHONE = "(555) 010-0001";

/** Env for the API, seed and schema push in the e2e run. */
export const serverEnv: Record<string, string> = {
  ...Object.fromEntries(Object.entries(process.env).filter((e): e is [string, string] => e[1] !== undefined)),
  DATABASE_URL,
  SESSION_SECRET,
  DEMO_FAMILY_PHONE: FAMILY_PHONE,
  EVENT_HASH_SALT: "e2e",
  LOG_LEVEL: "warn",
  NODE_ENV: "development",
  // Never call the real LaunchGood from tests; the browser tests mock it.
  LAUNCHGOOD_CLIENT_ID: "",
  LAUNCHGOOD_CLIENT_SECRET: "",
};
