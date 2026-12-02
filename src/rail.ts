import { define, renderItems, type Sdk, Widget } from "./base";

/** <bv-rail slot-id="article-end" catalog="articles" heading="Read next"> */
export class BvRail extends Widget {
  protected async render(sdk: Sdk) {
    const slot = this.getAttribute("slot-id") ?? "default";
    const items = await sdk.recommend({
      slot,
      catalog: this.getAttribute("catalog") ?? "default",
      limit: Number(this.getAttribute("limit")) || 8,
    });
    if (!items.length) return;
    renderItems(this, items, sdk, slot);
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
