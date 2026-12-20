import type { RecommendOpts, Sdk } from "./base";

/** Attributes `network-interests` is read from; a widget lists them in `observedAttributes` so a change re-renders. */
export const NETWORK_INTERESTS_ATTRIBUTES = ["network-interests"];

/** The recommend body with the `rules` the SDK accepts (the widgets' own options type does not list them). */
type WithRules = RecommendOpts & { rules?: Record<string, unknown> };

/**
 * `network-interests="false"` (RC-Q9) keeps the network's interests out of this widget's ranking: only
 * the person's first-party data counts. Any other value, or no attribute, sends nothing, so the slot's
 * own setting applies. The request then carries `rules: { networkInterests: false }`; a request that
 * sends rules replaces the slot's rules as a whole, so give the widget no other rules to lose.
 */
export function networkInterestsOff(el: HTMLElement): boolean {
  return el.getAttribute("network-interests")?.trim().toLowerCase() === "false";
}

/**
 * The SDK with `rules.networkInterests: false` added to every recommend body when the widget asks for
 * it; the rules the call already carries are kept. Everything else is the SDK itself.
 */
export function networkInterestsSdk(sdk: Sdk, el: HTMLElement): Sdk {
  if (!networkInterestsOff(el)) return sdk;
  return new Proxy(sdk, {
    get(target, key) {
      if (key === "recommend")
        return (o: WithRules) =>
          target.recommend({
            ...o,
            rules: { ...o.rules, networkInterests: false },
          } as RecommendOpts);
      const v = Reflect.get(target, key, target) as unknown;
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
}
