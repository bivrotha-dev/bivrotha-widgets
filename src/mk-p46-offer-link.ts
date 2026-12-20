/** The offer a `filters.channels` answer carries on each item (MK-72): the listing that matched. */
export interface OfferLinked {
  url?: string;
  offer?: { url?: string; price?: number; currency?: string; channel?: string };
}

const SAFE = /^(https?:\/\/|\/(?!\/))/i;
const safe = (u: unknown): string | undefined => (typeof u === "string" && SAFE.test(u) ? u : undefined);

/**
 * Where a card links: the matched offer's url when the answer has one, else the item's own.
 * An item listed on several channels has one url per listing, so the card must send the visitor
 * to the channel the slot asked for. An unsafe offer url falls back to the item url.
 */
export function itemHref(it: OfferLinked): string | undefined {
  return safe(it.offer?.url) ?? safe(it.url);
}
