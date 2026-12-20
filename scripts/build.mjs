// One self-registering ESM bundle per widget so each can be lazy-loaded alone, and `index` with all of them.
import { existsSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

// In the monorepo the SDK source is used (the build does not wait for the SDK's own build); in the
// standalone mirror the published `@bivrotha/sdk` package resolves.
const template = fileURLToPath(new URL("../../js/src/slots/template.ts", import.meta.url));
const embed = fileURLToPath(new URL("../../js/src/embed.ts", import.meta.url));
const alias = existsSync(template)
  ? { "@bivrotha/sdk/template": template, "@bivrotha/sdk/embed": embed }
  : {};

mkdirSync("dist", { recursive: true });
await build({
  entryPoints: {
    "recommended-items": "src/recommended.ts",
    "personalised-hero": "src/hero.ts",
    "content-rail": "src/rail.ts",
    "preference-centre": "src/preferences.ts",
    "aspect-form": "src/aspect-form.ts",
    index: "src/index.ts",
  },
  outdir: "dist",
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  legalComments: "none",
  // the card template function is inlined, so the bundles have no dependency
  alias,
});
