import { define, renderItems, reportShown, requestOf, type Sdk, Widget } from "./base";

/**
 * <bv-recommended slot-id="home"> or <bv-recommended catalog="shop" strategy="similar"
 * item-id="sku-1" limit="4">: fetches, renders, and reports recommendation_shown (when visible)
 * and recommendation_clicked with the recId, so the strategy report needs no code (REC-14).
 */
export class BvRecommended extends Widget {
  protected async render(sdk: Sdk) {
    const req = requestOf(this, 6);
    const items = await sdk.recommend(req);
    if (!items.length) return;
    renderItems(this, items, sdk, req.slot);
    reportShown(this, items, sdk, req.slot);
  }
}
define("bv-recommended", BvRecommended);
