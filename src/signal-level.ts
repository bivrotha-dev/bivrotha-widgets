import type { Item, RecommendOpts, Recs, Sdk, TrackOpts } from "./base";

/** The level of the signal behind a recommendation (RC-60): the item itself, its productKey or its cluster. */
const LEVELS = ["item", "product", "cluster", "group"];

const levelOf = (v: unknown): string | undefined =>
  typeof v === "string" && LEVELS.includes(v) ? v : undefined;

/** An item's own level: `reason.level` of the answer. */
const itemLevel = (i: Item | undefined): string | undefined =>
  i && typeof i.reason === "object" ? levelOf((i.reason as { level?: unknown }).level) : undefined;

/** `{ level }` of an item that has one, else nothing: spread it into the props of its click. */
export const levelOfItem = (i: Item): { level?: string } => {
  const level = itemLevel(i);
  return level ? { level } : {};
};

/** The level of an answer: `signalLevel`, else the level of its first item. */
export const answerLevel = (recs: Recs | undefined): string | undefined =>
  recs
    ? (levelOf((recs as { signalLevel?: unknown }).signalLevel) ?? itemLevel(recs[0]))
    : undefined;

/**
 * The SDK as the recommendation widgets use it, with the `level` of the answer sent along: the
 * `recommendation_shown` of an answer carries its `signalLevel`, a `recommendation_clicked` or
 * `recommendation_converted` the `reason.level` of its item, so the model cards report the three
 * levels apart. An answer or item without a level (a strategy with no co-signals) sends nothing
 * extra, and an event that already carries `level` keeps it. Every other call is the SDK's own.
 */
export function levelSdk(sdk: Sdk): Sdk {
  let last: Recs | undefined;
  return new Proxy(sdk, {
    get(target, key) {
      if (key === "recommend")
        return async (o: RecommendOpts) => {
          last = await target.recommend(o);
          return last;
        };
      if (key === "track" && target.track)
        return (...args: [string, Record<string, unknown>?, TrackOpts?]) => {
          const [name, props, opts] = args;
          // system events ($exposure) are the SDK's own: forwarded exactly as called
          if (name.startsWith("$")) return target.track?.(...args);
          const shown = name === "recommendation_shown";
          const item =
            name === "recommendation_clicked" || name === "recommendation_converted"
              ? last?.find((i) => i.id === props?.itemId)
              : undefined;
          const level =
            props && !("level" in props)
              ? shown
                ? answerLevel(last)
                : itemLevel(item)
              : undefined;
          return target.track?.(name, level ? { ...props, level } : props, opts);
        };
      const v = Reflect.get(target, key, target) as unknown;
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}
