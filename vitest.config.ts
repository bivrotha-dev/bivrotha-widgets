import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The monorepo's SDK source, else (standalone mirror) the published package.
const template = fileURLToPath(new URL("../js/src/slots/template.ts", import.meta.url));

export default defineConfig({
  resolve: { alias: existsSync(template) ? { "@bivrotha/sdk/template": template } : {} },
  test: { environment: "happy-dom", include: ["test/**/*.test.ts"] },
});
