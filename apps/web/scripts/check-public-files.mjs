/** Fails the build if anything secret ended up in the files every visitor can download. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const web = path.resolve(import.meta.dirname, "..");
const envFile = path.resolve(web, "../../.env.local");
const settings = { ...(existsSync(envFile) ? parseEnv(readFileSync(envFile, "utf8")) : {}), ...process.env };
const isSecret = (name) => /(SECRET|TOKEN|KEY|PASSWORD|DATABASE_URL)$/.test(name) && !/^(npm_|EXPO_PUBLIC_|NEXT_PUBLIC_)/.test(name);
const secrets = Object.entries(settings).filter(([name, value]) => isSecret(name) && value && value.length >= 12);

const problems = [];
for (const dir of [".next/static", "public"]) {
  for (const entry of readdirSync(path.join(web, dir), { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    if (/\.env|\.pem$|\.p8$/.test(entry.name)) problems.push(`${file} is a private file`);
    const text = readFileSync(file, "latin1");
    for (const [name, value] of secrets) if (text.includes(value)) problems.push(`${file} contains ${name}`);
  }
}
if (problems.length > 0) {
  console.error(`Build stopped: secrets in public files.\n${problems.join("\n")}`);
  process.exit(1);
}
console.log("No secrets in public files.");
