/**
 * The stated `size` preference when it is an object by group (MK-41), as lines of text for the
 * preference centre: `footwear (womens): eu:39, uk:8`. A list is not handled here (the presenter
 * joins it already). preference-present.ts calls this for the type `size_map`.
 */
const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

export function sizeLines(value: unknown): string[] | null {
  if (!isObj(value)) return null;
  return Object.entries(value)
    .filter(([, labels]) => Array.isArray(labels) && labels.length > 0)
    .map(([key, labels]) => {
      const [group = key, scale] = key.split(".");
      return `${group}${scale ? ` (${scale})` : ""}: ${(labels as unknown[]).map(String).join(", ")}`;
    });
}
