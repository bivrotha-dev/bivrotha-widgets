import { define, renderItems, type Sdk, Widget } from "./base";

/** <bv-recommended slot-id="home" catalog="products" limit="4"> */
export class BvRecommended extends Widget {
  protected async render(sdk: Sdk) {
    const slot = this.getAttribute("slot-id") ?? "default";
    const items = await sdk.recommend({
      slot,
      catalog: this.getAttribute("catalog") ?? "default",
      limit: Number(this.getAttribute("limit")) || 6,
    });
    if (items.length) renderItems(this, items, sdk, slot);
  }
}
define("bv-recommended", BvRecommended);
