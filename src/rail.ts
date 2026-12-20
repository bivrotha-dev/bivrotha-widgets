import { define, RecommendWidget, type Sdk } from "./base";
import { levelSdk } from "./signal-level";

/** <bv-rail slot-id="article-end" catalog="articles" heading="Read next"> */
export class BvRail extends RecommendWidget {
  static observedAttributes = [...RecommendWidget.observedAttributes, "heading"];
  protected readonly defaultLimit = 8;

  /** Reports the signal level of the answer with its events (RC-60). */
  protected override async render(sdk: Sdk): Promise<void> {
    await super.render(levelSdk(sdk));
  }

  protected decorate() {
    const h = this.getAttribute("heading");
    if (h) {
      const el = document.createElement("h3");
      el.textContent = h;
      this.prepend(el);
    }
    this.setAttribute("role", "region");
    this.style.cssText = "display:block;overflow-x:auto";
  }
}
define("bv-rail", BvRail);
