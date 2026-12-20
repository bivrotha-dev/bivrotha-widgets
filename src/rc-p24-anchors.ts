/** The `itemIds` body field (RC-57) that `bv-recommended` reads from the `item-ids` attribute. */
export interface AnchorOpts {
  itemIds?: string[];
}

/** Attribute the option comes from; a widget lists it in `observedAttributes` so a change re-renders. */
export const ANCHOR_ATTRIBUTES = ["item-ids"];

/**
 * `item-ids="a,b"` sends `itemIds: ["a","b"]` (ids trimmed, empties dropped; at most 50, as the API
 * checks). It is sent next to `item-id` when both are set, so the API refuses the pair with its own
 * `400` on `itemId` instead of the widget picking one silently.
 */
export function anchorOpts(el: HTMLElement): AnchorOpts {
  const ids = (el.getAttribute("item-ids") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return ids.length ? { itemIds: ids } : {};
}
