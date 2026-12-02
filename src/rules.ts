export interface Rule {
  feature: string;
  op: ">" | ">=" | "<" | "<=" | "==" | "!=";
  value: number;
  block: string;
}

const RE = /^\s*([\w.*-]+)\s*(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?)\s*=>\s*([\w-]+)\s*$/;

/** Parses lines like `interest.devtools > 0.7 => devtools`, split on newline or ';'. Bad lines are dropped. */
export function parseRules(src: string): Rule[] {
  const out: Rule[] = [];
  for (const line of src.split(/[\n;]/)) {
    const m = RE.exec(line);
    if (m) {
      const [, feature = "", op = "", value = "", block = ""] = m;
      out.push({ feature, op: op as Rule["op"], value: Number(value), block });
    }
  }
  return out;
}

const CMP: Record<Rule["op"], (a: number, b: number) => boolean> = {
  ">": (a, b) => a > b,
  ">=": (a, b) => a >= b,
  "<": (a, b) => a < b,
  "<=": (a, b) => a <= b,
  "==": (a, b) => a === b,
  "!=": (a, b) => a !== b,
};

/** First matching rule wins; non-numeric or missing features never match. */
export function evaluate(rules: Rule[], features: Record<string, unknown>): string | undefined {
  for (const r of rules) {
    const v = features[r.feature];
    if (typeof v === "number" && CMP[r.op](v, r.value)) return r.block;
  }
  return undefined;
}
