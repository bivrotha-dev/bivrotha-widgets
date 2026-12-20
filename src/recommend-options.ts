import type { RecommendOpts, Sdk } from "./base";

/** The fallback options of the recommend body (RC-51) that `bv-recommended` reads from attributes. */
export interface FallbackOpts {
  fallbacks?: string[];
  minItems?: number;
  topUp?: boolean;
}

/** Attributes the options come from; a widget lists them in `observedAttributes` so a change re-renders. */
export const FALLBACK_ATTRIBUTES = ["min-items", "fallbacks", "top-up"];

/**
 * `min-items="3"` (an integer, 0 or more), `fallbacks="popular,newest"` (a list; present and empty,
 * `fallbacks=""`, means none: the widget then shows nothing rather than a substitute) and `top-up`
 * (`top-up="false"` turns it off). An attribute that is not there sends nothing, so the slot's own
 * defaults apply.
 */
export function fallbackOpts(el: HTMLElement): FallbackOpts {
  const o: FallbackOpts = {};
  const min = el.getAttribute("min-items");
  if (min !== null && /^\d+$/.test(min.trim())) o.minItems = Number(min);
  const list = el.getAttribute("fallbacks");
  if (list !== null)
    o.fallbacks = list
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const top = el.getAttribute("top-up");
  if (top !== null) o.topUp = top.trim().toLowerCase() !== "false";
  return o;
}

/**
 * The SDK with `extra` added to every recommend body. Everything else is the SDK itself (methods
 * keep their own `this`, so an SDK with private fields works).
 */
export function withOptions(sdk: Sdk, extra: Partial<RecommendOpts> & FallbackOpts): Sdk {
  if (!Object.keys(extra).length) return sdk;
  return new Proxy(sdk, {
    get(target, key) {
      if (key === "recommend") return (o: RecommendOpts) => target.recommend({ ...o, ...extra });
      const v = Reflect.get(target, key, target) as unknown;
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}
