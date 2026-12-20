// the one Node call the tests make (reading a source file); the package carries no @types/node
declare module "node:fs" {
  export function readFileSync(p: URL | string, enc: "utf8"): string;
}

declare const process: { cwd(): string };
