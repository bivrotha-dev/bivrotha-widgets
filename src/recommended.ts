import { define, RecommendWidget, type Sdk } from "./base";
import { FALLBACK_ATTRIBUTES, fallbackOpts, withOptions } from "./recommend-options";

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
 */
export class BvRecommended extends RecommendWidget {
  static observedAttributes = [...RecommendWidget.observedAttributes, ...FALLBACK_ATTRIBUTES];
  protected readonly defaultLimit = 6;

  protected override render(sdk: Sdk) {
    return super.render(withOptions(sdk, fallbackOpts(this)));
  }
}
define("bv-recommended", BvRecommended);
