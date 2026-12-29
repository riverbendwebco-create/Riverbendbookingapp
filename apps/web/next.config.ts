import { existsSync } from "node:fs";
import path from "node:path";
import type { NextConfig } from "next";

// One .env.local at the repository root serves every package.
const root = path.resolve(process.cwd(), "../..");
const envFile = path.join(root, ".env.local");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config: NextConfig = {
  transpilePackages: ["@rivbend/db", "@rivbend/shared"],
  outputFileTracingRoot: root,
  turbopack: { root },
  poweredByHeader: false,
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        // Booking and reset links hold private tokens, so never pass them on.
        { key: "Referrer-Policy", value: "same-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
        { key: "X-Robots-Tag", value: "noindex" },
      ],
    },
  ],
};
export default config;
