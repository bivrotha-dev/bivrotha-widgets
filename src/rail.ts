import { define, renderItems, reportShown, requestOf, type Sdk, Widget } from "./base";

/** <bv-rail slot-id="article-end" catalog="articles" heading="Read next"> */
export class BvRail extends Widget {
  protected async render(sdk: Sdk) {
    const req = requestOf(this, 8);
    const items = await sdk.recommend(req);
    if (!items.length) return;
    renderItems(this, items, sdk, req.slot);
    reportShown(this, items, sdk, req.slot);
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
