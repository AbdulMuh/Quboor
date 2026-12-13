/**
 * Before the servers start: make sure the e2e database exists, push the schema,
 * and reset it to the demo seed. Runs once per `playwright test`.
 */
import { execSync } from "node:child_process";
import { DATABASE_URL, ROOT, serverEnv } from "./env";

function run(cmd: string) {
  execSync(cmd, { cwd: ROOT, env: serverEnv, stdio: "inherit" });
}

export function prepareDatabase() {
  const url = new URL(DATABASE_URL);
  const name = url.pathname.slice(1);
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw new Error(`Unexpected e2e database name: ${name}`);
  // This database is wiped on every run: never let it be the dev or production one.
  if (!/e2e/i.test(name)) {
    throw new Error(`Refusing to reset "${name}": the e2e database name must contain "e2e".`);
  }
  const admin = new URL(DATABASE_URL);
  admin.pathname = "/postgres";
  try {
    execSync(`psql "${admin}" -Atc "select 1 from pg_database where datname='${name}'" | grep -q 1 || psql "${admin}" -qc 'create database "${name}"'`, {
      stdio: "inherit",
      shell: "/bin/sh",
    });
  } catch {
    console.warn(
      `[e2e] Could not create database "${name}". If the run fails, create it once as a Postgres superuser:\n` +
        `      psql -d postgres -c 'create database ${name} owner ${url.username || "<db user>"}'`,
    );
  }
  run("pnpm --filter @workspace/db run push-force");
  run("pnpm run seed");
}
