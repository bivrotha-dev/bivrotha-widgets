import { define, RecommendWidget } from "./base";

/**
 * <bv-recommended slot-id="home"> or <bv-recommended catalog="shop" strategy="similar"
 * item-id="sku-1" limit="4" fields="price,brand">: fetches, renders, and reports
 * recommendation_shown (when visible) and recommendation_clicked with the recId, so the strategy
 * report needs no code (REC-14). `locale="es"` words the reason text (`reason.text`, the card's
 * `reason` field) in that language (MK-98). A direct child `<template data-card>` is the card.
 */
export class BvRecommended extends RecommendWidget {
  protected readonly defaultLimit = 6;
}
define("bv-recommended", BvRecommended);
