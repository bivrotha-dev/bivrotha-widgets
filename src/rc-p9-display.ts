import type { RecommendOpts } from "./base";

/** The filters a widget sets from attributes (RC-31, RC-32). */
export interface DisplayFilters {
  displayCurrency?: string;
  minDropPercent?: number;
  withinDays?: number;
}

/** Attributes the filters come from; a widget lists them in `observedAttributes` so a change re-renders. */
export const DISPLAY_ATTRIBUTES = [
  "display-currency",
  "min-drop-percent",
  "within-days",
  "show-drop",
];

/**
 * `display-currency="EUR"` sends `filters.displayCurrency` (the buyer's currency: each card's
 * `displayPrice` is in it), `min-drop-percent="10"` sends `filters.minDropPercent` and
 * `within-days="60"` sends `filters.withinDays`. A value that is not valid is left out, so the
 * API's own defaults apply. The request's `filters` replace a slot's own, so a widget that names a
 * `slot-id` keeps the slot's filters only when it sends none of these.
 */
export function displayOpts(el: HTMLElement): Partial<RecommendOpts> {
  const f: DisplayFilters = {};
  const cur = el.getAttribute("display-currency")?.trim().toUpperCase();
  if (cur && /^[A-Z]{3}$/.test(cur)) f.displayCurrency = cur;
  const drop = Number(el.getAttribute("min-drop-percent"));
  if (el.getAttribute("min-drop-percent")?.trim() && drop >= 0 && drop <= 100)
    f.minDropPercent = drop;
  const days = Number(el.getAttribute("within-days"));
  if (Number.isInteger(days) && days >= 1 && days <= 365) f.withinDays = days;
  return Object.keys(f).length ? { filters: f as Record<string, unknown> } : {};
}

/** `-30%` for an item that fell 30% (a drop under 1% rounds to nothing and shows no badge). */
export function dropBadge(dropPercent: unknown): string | undefined {
  const n =
    typeof dropPercent === "number" && Number.isFinite(dropPercent) ? Math.round(dropPercent) : 0;
  return n >= 1 ? `-${n}%` : undefined;
}

/** `$74.52` for a displayPrice in its currency; the plain number and code where the currency is unknown to Intl. */
export function formatDisplayPrice(price: number, currency: unknown): string {
  const code = typeof currency === "string" ? currency : "";
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency: code }).format(price);
  } catch {
    return code ? `${price} ${code}` : String(price);
  }
}
