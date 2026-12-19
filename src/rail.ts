import { define, RecommendWidget } from "./base";

/** <bv-rail slot-id="article-end" catalog="articles" heading="Read next"> */
export class BvRail extends RecommendWidget {
  static observedAttributes = [...RecommendWidget.observedAttributes, "heading"];
  protected readonly defaultLimit = 8;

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
