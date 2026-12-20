import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// The monorepo's SDK source, else (standalone mirror) the published package.
const template = fileURLToPath(new URL("../js/src/slots/template.ts", import.meta.url));
const embed = fileURLToPath(new URL("../js/src/embed.ts", import.meta.url));

export default defineConfig({
  resolve: {
    alias: existsSync(template)
      ? { "@bivrotha/sdk/template": template, "@bivrotha/sdk/embed": embed }
      : {},
  },
  test: { environment: "happy-dom", include: ["test/**/*.test.ts"] },
});
