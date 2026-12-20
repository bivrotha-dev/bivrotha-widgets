/**
 * RC-55: the ids of the items an exposure rule's exploration positions added to a list, for the
 * `exploredItemIds` of `recommendation_shown`. The edge marks them `exploration: true`; the engine
 * counts them as `explored` in the slot's exposure counts. Sponsored items are a list of their own
 * (`sponsoredItemIds`) and are never listed here.
 */
export function exploredIds(
  items: ReadonlyArray<{ id: string; exploration?: boolean; sponsored?: boolean }>,
): string[] {
  return items.filter((i) => i.exploration && !i.sponsored).map((i) => i.id);
}
