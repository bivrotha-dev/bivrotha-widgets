// One self-registering ESM bundle per widget so each can be lazy-loaded alone.
import { mkdirSync } from "node:fs";
import { build } from "esbuild";

mkdirSync("dist", { recursive: true });
await build({
  entryPoints: {
    "recommended-items": "src/recommended.ts",
    "personalised-hero": "src/hero.ts",
    "content-rail": "src/rail.ts",
    "preference-centre": "src/preferences.ts",
  },
  outdir: "dist",
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  legalComments: "none",
});
