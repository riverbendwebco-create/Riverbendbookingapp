import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: { fileParallelism: false, hookTimeout: 60_000, testTimeout: 60_000, setupFiles: ["./test/env.ts"] },
});
