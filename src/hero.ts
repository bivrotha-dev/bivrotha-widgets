import { define, type Sdk, Widget } from "./base";
import { evaluate, parseRules } from "./rules";

/**
 * <bv-hero rules="interest.devtools > 0.7 => devtools">
 *   <template data-block="default">..</template><template data-block="devtools">..</template>
 * </bv-hero>
 * Holdout visitors (engine feature `holdout` truthy) always get the default block.
 */
export class BvHero extends Widget {
  protected async render(sdk: Sdk) {
    const rules = parseRules(this.getAttribute("rules") ?? "");
    const f = await sdk.features([...new Set(rules.map((r) => r.feature)), "holdout"]);
    const holdout = f.holdout === true || f.holdout === 1;
    const block = (!holdout && evaluate(rules, f)) || "default";
    const tpl = [...this.querySelectorAll("template")].find((t) => t.dataset.block === block);
    if (!tpl) return;
    this.replaceChildren(tpl.content.cloneNode(true));
    this.dataset.block = block;
    this.dataset.holdout = String(holdout);
    sdk.track?.("widget_view", { widget: "hero", block, holdout });
  }
}
define("bv-hero", BvHero);
