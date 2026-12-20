/**
 * How the preference centre widget shows a stored preference (PF-79, PF-76): the label of a key in
 * the visitor's language, keys grouped and ordered by their definitions, one readable line per
 * value. The hosted centre holds the same rules (app/src/features/preferences/present.ts); the
 * two are kept in step by their tests.
 */

import { sizeLines } from "./size-groups";

export interface PreferenceDefinition {
  key: string;
  type?: string;
  label?: string;
  labels?: Record<string, string>;
  displayGroup?: string;
  order?: number;
  fields?: { name: string; label?: string; labels?: Record<string, string> }[] | null;
}

export type Definitions = Record<string, PreferenceDefinition>;

export const definitionMap = (list: PreferenceDefinition[] | undefined | null): Definitions =>
  Object.fromEntries((list ?? []).map((d) => [d.key, d]));

/** Text for a language: the exact tag (`de-AT`), then its language part (`de`), then `fallback`. */
export function inLanguage(
  labels: Record<string, string> | undefined,
  fallback: string | undefined,
  locale: string,
): string {
  const by = (tag: string) =>
    Object.entries(labels ?? {}).find(([k]) => k.toLowerCase() === tag.toLowerCase())?.[1];
  const tag = locale.replace("_", "-");
  return by(tag) ?? by(tag.split("-")[0] ?? "") ?? (fallback || "");
}

/** Labels of the standard owner-list keys (RC-53), by language, for a key the org has not defined. */
const STANDARD_LABELS: Record<string, Record<string, string>> = {
  sizes: { en: "Sizes by garment" },
  hidden_owners: {
    en: "Hidden sellers",
    es: "Vendedores ocultos",
    fr: "Vendeurs masqués",
    de: "Ausgeblendete Verkäufer",
    it: "Venditori nascosti",
    pt: "Vendedores ocultos",
    nl: "Verborgen verkopers",
    pl: "Ukryci sprzedawcy",
    sv: "Dolda säljare",
    ja: "非表示の出品者",
  },
  followed_owners: {
    en: "Followed sellers",
    es: "Vendedores que sigues",
    fr: "Vendeurs suivis",
    de: "Gefolgte Verkäufer",
    it: "Venditori seguiti",
    pt: "Vendedores seguidos",
    nl: "Gevolgde verkopers",
    pl: "Obserwowani sprzedawcy",
    sv: "Följda säljare",
    ja: "フォロー中の出品者",
  },
  followed_brands: {
    en: "Followed brands",
    es: "Marcas que sigues",
    fr: "Marques suivies",
    de: "Gefolgte Marken",
    it: "Marchi seguiti",
    pt: "Marcas seguidas",
    nl: "Gevolgde merken",
    pl: "Obserwowane marki",
    sv: "Följda varumärken",
    ja: "フォロー中のブランド",
  },
  followed_categories: {
    en: "Followed categories",
    es: "Categorías que sigues",
    fr: "Catégories suivies",
    de: "Gefolgte Kategorien",
    it: "Categorie seguite",
    pt: "Categorias seguidas",
    nl: "Gevolgde categorieën",
    pl: "Obserwowane kategorie",
    sv: "Följda kategorier",
    ja: "フォロー中のカテゴリ",
  },
};

/**
 * The label of a key: its translation, else `label`, else the built-in label of a standard
 * owner-list key, else the key with underscores as spaces.
 */
export function labelOf(
  def: PreferenceDefinition | undefined,
  key: string,
  locale: string,
): string {
  return (
    inLanguage(def?.labels, def?.label, locale) ||
    inLanguage(STANDARD_LABELS[key], undefined, locale) ||
    inLanguage(STANDARD_LABELS[key], undefined, "en") ||
    key.replaceAll("_", " ")
  );
}

/** Keys in display order: ungrouped first, then each group by name; within one, by order then key. */
export function arrange(keys: string[], defs: Definitions): { group: string; keys: string[] }[] {
  const group = (k: string) => defs[k]?.displayGroup ?? "";
  const at = (k: string) => defs[k]?.order ?? 0;
  const sorted = [...keys].sort(
    (a, b) => group(a).localeCompare(group(b)) || at(a) - at(b) || (a < b ? -1 : a > b ? 1 : 0),
  );
  const out: { group: string; keys: string[] }[] = [];
  for (const k of sorted) {
    const last = out[out.length - 1];
    if (last && last.group === group(k)) last.keys.push(k);
    else out.push({ group: group(k), keys: [k] });
  }
  return out;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const plain = (v: unknown): string =>
  Array.isArray(v) ? v.map(plain).join(", ") : isObj(v) ? JSON.stringify(v) : String(v);
const range = (v: Record<string, unknown>) => `${plain(v.min)} to ${plain(v.max)}`;
const band = (v: Record<string, unknown>) =>
  `${range(v)}${typeof v.currency === "string" ? ` ${v.currency}` : ""}`;

const SIZE_SCALES: Record<string, string> = {
  mens: "men's",
  womens: "women's",
  kids: "kids'",
  unisex: "unisex",
};
/** The heading of a garment domain: `footwear` and `shoes` are both "Shoes". */
const domainName = (d: string) =>
  d === "footwear" || d === "shoes" ? "Shoes" : `${d.charAt(0).toUpperCase()}${d.slice(1)}`;

/** The entries of a stored `sizes` value that have a domain and a value (PF-72). */
const sizeEntries = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v)
    ? v.filter(
        (e): e is Record<string, unknown> =>
          isObj(e) && typeof e.domain === "string" && typeof e.value === "string",
      )
    : [];

/** One entry as a person reads it: `US 10.5 (men's)`, `M`. */
const sizeText = (e: Record<string, unknown>) => {
  const system = typeof e.system === "string" && e.system ? `${e.system.toUpperCase()} ` : "";
  const scale = typeof e.scale === "string" ? SIZE_SCALES[e.scale] : undefined;
  return `${system}${plain(e.value)}${scale ? ` (${scale})` : ""}`;
};

/**
 * The `sizes` preference by garment domain (PF-72): the line a person reads, `Shoes: US 10.5
 * (men's), EU 44.5`, the domain's name for a remove button, and the value without that domain.
 */
export function sizeDomains(
  value: unknown,
): { domain: string; name: string; line: string; rest: unknown[] }[] {
  const entries = sizeEntries(value);
  const domains = [...new Set(entries.map((e) => String(e.domain)))];
  return domains.map((domain) => {
    const own = entries.filter((e) => e.domain === domain).map(sizeText);
    return {
      domain,
      name: domainName(domain),
      line: `${domainName(domain)}: ${own.join(", ")}`,
      rest: entries.filter((e) => e.domain !== domain),
    };
  });
}

/** The value as lines of text: a price band `min to max CUR`, one line per category or object. */
export function showLines(
  def: PreferenceDefinition | undefined,
  value: unknown,
  locale: string,
): string[] {
  const type = def?.type;
  if (isObj(value) && type === "size_map") {
    const lines = sizeLines(value);
    if (lines?.length) return lines; // one line per group (RC-64)
  }
  if (isObj(value) && (type === "price_band" || (!type && "currency" in value && "min" in value)))
    return [band(value)];
  if (isObj(value) && type === "number_range") return [range(value)];
  if (Array.isArray(value) && value.length && value.every(isObj)) {
    const rows = value as Record<string, unknown>[];
    if (type === "size_list" || (!type && rows.every((r) => "domain" in r && "value" in r)))
      return sizeDomains(rows).map((d) => d.line);
    if (
      type === "price_band_list" ||
      (!type && rows.every((r) => "category" in r && "currency" in r))
    )
      return rows.map((r) => `${plain(r.category)}: ${band(r)}`);
    if (type === "object_list") {
      const fields = def?.fields ?? [];
      const name = (k: string) => {
        const f = fields.find((x) => x.name === k);
        return inLanguage(f?.labels, f?.label, locale) || k.replaceAll("_", " ");
      };
      return rows.map((r) =>
        Object.entries(r)
          .map(([k, v]) => `${name(k)}: ${plain(v)}`)
          .join(", "),
      );
    }
  }
  return [plain(value)];
}
