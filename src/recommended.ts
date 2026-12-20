import { cardTemplate, define, type Item, RecommendWidget, type Sdk } from "./base";
import { FALLBACK_ATTRIBUTES, fallbackOpts } from "./recommend-options";
import { PAGING_ATTRIBUTES, pagedSdk, pagingOpts, startPaging } from "./recommend-paging";

/**
 * <bv-recommended slot-id="home"> or <bv-recommended catalog="shop" strategy="similar"
 * item-id="sku-1" limit="4" fields="price,brand">: fetches, renders, and reports
 * recommendation_shown (when visible) and recommendation_clicked with the recId, so the strategy
 * report needs no code (REC-14). `locale="es"` words the reason text (`reason.text`, the card's
 * `reason` field) in that language (MK-98). A direct child `<template data-card>` is the card.
 *
 * `min-items="3"` shows nothing (and reports nothing) when fewer items than that were found;
 * `fallbacks="popular,newest"` names the substitutes tried when the strategy finds nothing, and
 * `fallbacks=""` means none; `top-up` fills a short list from them (RC-51).
 *
 * `paging` loads the next page (`limit` items) when the end of the list scrolls into view
 * (RC-50); `mix="for_you:0.6,newest:0.4"` blends 2 to 5 strategies into one list, reports
 * `recommendation_shown` once per component and sends each click with its item's own strategy
 * (RC-58).
 */
export class BvRecommended extends RecommendWidget {
  static observedAttributes = [
    ...RecommendWidget.observedAttributes,
    ...FALLBACK_ATTRIBUTES,
    ...PAGING_ATTRIBUTES,
  ];
  protected readonly defaultLimit = 6;
  private pageCard?: HTMLTemplateElement;
  private stopPaging?: () => void;

  override connectedCallback() {
    this.pageCard ??= cardTemplate(this); // before the first render replaces the children
    super.connectedCallback();
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.stopPaging?.();
  }

  protected override async render(sdk: Sdk): Promise<void> {
    this.stopPaging?.();
    const n = this.seq;
    const opts = { ...fallbackOpts(this), ...pagingOpts(this) };
    const paged = pagedSdk(sdk, opts);
    await super.render(paged.sdk);
    const first = paged.last();
    if (n !== this.seq || !first?.length || !first.nextCursor) return;
    if (this.getAttribute("paging")?.trim().toLowerCase() === "false") return;
    const limit = Number(this.getAttribute("limit")) || this.defaultLimit;
    const fields = (this.getAttribute("fields") ?? "")
      .split(",")
      .map((f) => f.trim())
      .filter(Boolean);
    const slot = this.getAttribute("slot-id") ?? undefined;
    this.stopPaging = startPaging(
      {
        el: this,
        sdk,
        slot,
        card: this.pageCard,
        next: (cursor) =>
          sdk.recommend({ cursor, limit, ...(fields.length ? { fields } : {}), client: "widgets" }),
        onPage: (items: Item[]) => this.items.push(...items),
      },
      first.nextCursor,
      [...first],
    );
  }
}
define("bv-recommended", BvRecommended);
