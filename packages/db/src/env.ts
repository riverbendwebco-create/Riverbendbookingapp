import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Loads .env.local from the repository root. Variables already set win.
 *
 * Never write this path as new URL(".env.local", import.meta.url). The web
 * bundler reads that as "publish this file" and copies the secrets into the
 * site's public files. `npm run build` checks for this.
 */
export function loadLocalEnv(): void {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}

/**
 * Production is off until launch is approved. APP_ENV must be set to a known
 * non-production value, so a forgotten variable stops the script too.
 */
export function assertNotProduction(env: NodeJS.ProcessEnv = process.env): void {
  if (!["development", "staging", "test"].includes(env.APP_ENV ?? "")) {
    throw new Error(`APP_ENV must be development, staging or test (got "${env.APP_ENV ?? ""}").`);
  }
  if ((env.SQUARE_ENVIRONMENT || "sandbox") !== "sandbox") {
    throw new Error("SQUARE_ENVIRONMENT must be sandbox until production is approved.");
  }
}

/** Extra guard for scripts that delete data: the database name must say it is disposable. */
export function assertDisposableDatabase(url: string): void {
  const name = new URL(url).pathname.slice(1);
  if (!/(^|_)(staging|test)(_|$)/.test(name)) {
    throw new Error(`Refusing to run: database "${name}" must have "staging" or "test" in its name.`);
  }
}

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set. Copy .env.example to .env.local first.`);
  return value;
}
