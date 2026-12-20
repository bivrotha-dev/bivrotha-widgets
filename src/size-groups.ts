/**
 * The stated `size` preference when it is an object by group (MK-41, RC-64): as lines of text for the
 * preference centre (`footwear (womens): US 10.5, 11`), and the other way round, the value a size
 * picker writes. A group holds a list of labels (`["uk:8"]`) or `{system, values}`. A flat list is
 * not handled here (the presenter joins it already). preference-present.ts calls sizeLines for the
 * type `size_map`.
 */
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** The size tables a group names (`shoes` is read as `footwear`). */
export const SIZE_GROUPS = ["footwear", "tops", "bottoms", "dresses", "outerwear"] as const;
/** The sizing systems of the conversion table (GET /api/v1/aspects/size-conversions). */
export const SIZE_SYSTEMS = [
  "us",
  "uk",
  "eu",
  "fr",
  "it",
  "de",
  "jp",
  "cn",
  "kr",
  "au",
  "br",
  "mx",
  "alpha",
  "cm",
  "in",
  "mondopoint",
] as const;

/** What one group holds: its labels, and the system they are written in when it names one. */
export interface SizeGroupEntry {
  system?: string;
  values: string[];
}

/** One group of a stored value, as a list or as `{system, values}`; null when it holds no size. */
export function groupEntry(v: unknown): SizeGroupEntry | null {
  const list = Array.isArray(v) ? v : isObj(v) && Array.isArray(v.values) ? v.values : null;
  const values = (list ?? []).filter((x): x is string => typeof x === "string" && x.trim() !== "");
  if (!values.length) return null;
  const system = isObj(v) && typeof v.system === "string" && v.system ? v.system : undefined;
  return system ? { system, values } : { values };
}

export function sizeLines(value: unknown): string[] | null {
  if (!isObj(value)) return null;
  const lines: string[] = [];
  for (const [key, v] of Object.entries(value)) {
    const e = groupEntry(v);
    if (!e) continue;
    const [group = key, scale] = key.split(".");
    lines.push(
      `${group}${scale ? ` (${scale})` : ""}: ${e.system ? `${e.system.toUpperCase()} ` : ""}${e.values.join(", ")}`,
    );
  }
  return lines;
}

/**
 * The value of the `size` preference a picker writes: a group with sizes becomes `{system, values}`
 * (a list when no system is chosen), a group without sizes is left out. null when nothing is left,
 * which clears the preference.
 */
export function sizeValue(rows: Record<string, SizeGroupEntry>): Record<string, unknown> | null {
  const out: Record<string, unknown> = {};
  for (const [group, e] of Object.entries(rows)) {
    const values = e.values.map((v) => v.trim()).filter(Boolean);
    if (values.length) out[group] = e.system ? { system: e.system, values } : values;
  }
  return Object.keys(out).length ? out : null;
}

/** "10.5, 11" as labels: split on commas, trimmed, empty ones dropped. */
export const parseSizeText = (text: string): string[] =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
