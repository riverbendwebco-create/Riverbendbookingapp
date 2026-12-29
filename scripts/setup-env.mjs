/** Makes .env.local from the example, with fresh random secrets. Never changes an existing file. */
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const target = path.join(root, ".env.local");
if (existsSync(target)) {
  console.log(".env.local already exists, so nothing changed.");
} else {
  const text = readFileSync(path.join(root, ".env.example"), "utf8").replace(/^(SESSION_SECRET|JOBS_SECRET|TOKEN_ENCRYPTION_KEY)=$/gm, (_, name) => `${name}=${randomBytes(32).toString("base64")}`);
  writeFileSync(target, text, { mode: 0o600 });
  console.log("Made .env.local with new local secrets.");
}
