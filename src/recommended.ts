import { createEmbed, type EmbedFeedback, type EmbedItems } from "@bivrotha/sdk/embed";
import {
  cardTemplate,
  define,
  type Item,
  type RecommendOpts,
  RecommendWidget,
  type Recs,
  type Sdk,
} from "./base";
import { NETWORK_INTERESTS_ATTRIBUTES, networkInterestsSdk } from "./network-interests";
import { DISPLAY_ATTRIBUTES, displayOpts } from "./rc-p9-display";
import { ANCHOR_ATTRIBUTES, anchorOpts } from "./rc-p24-anchors";
import { FALLBACK_ATTRIBUTES, fallbackOpts } from "./recommend-options";
import { PAGING_ATTRIBUTES, pagedSdk, pagingOpts, startPaging } from "./recommend-paging";
import { levelSdk } from "./signal-level";

/**
 * <bv-recommended slot-id="home"> or <bv-recommended catalog="shop" strategy="similar"
 * item-id="sku-1" limit="4" fields="price,brand">: fetches, renders, and reports
 * recommendation_shown (when visible) and recommendation_clicked with the recId, so the strategy
 * report needs no code (REC-14); the events also carry `level` (item, product or cluster) when the
 * answer says which signal an item came from (RC-60). `locale="es"` words the reason text (`reason.text`, the card's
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
 *
 * `display-currency="EUR"` shows each card's price in that currency (`displayPrice`, indicative, from
 * the daily reference rates; priceMin and priceMax are then amounts in it) and `min-drop-percent` and
 * `within-days` narrow `price_dropped`; `show-drop` puts a `-30%` badge on a card whose item has a
 * `dropPercent` (RC-31, RC-32). The request's filters replace a slot's own.
 *
 * On a page of another site (MK-83): `<bv-recommended embed-key="bvp_..." embed-token="e1...."
 * slot-id="more-from-shop" strategy="similar" item-id="sku-1">` needs no SDK on the page and no
 * storage: it uses `@bivrotha/sdk/embed`, sends no id, and draws in a shadow root so the host
 * page's CSS does not reach it (light children show until the first cards arrive and again when
 * there are none). `embed-endpoint` overrides the edge URL. Set the attributes before the element
 * is connected. An embed widget does not page or blend (the embed client has no cursor).
 */
export class BvRecommended extends RecommendWidget {
  static observedAttributes = [
    ...RecommendWidget.observedAttributes,
    ...FALLBACK_ATTRIBUTES,
    ...ANCHOR_ATTRIBUTES,
    ...DISPLAY_ATTRIBUTES,
    ...PAGING_ATTRIBUTES,
    ...NETWORK_INTERESTS_ATTRIBUTES,
    "embed-token",
    "embed-key",
    "embed-endpoint",
  ];
  protected readonly defaultLimit = 6;
  private pageCard?: HTMLTemplateElement | undefined;
  private stopPaging?: () => void;
  private embedded?: Sdk;
  private embeddedWith = "";

  protected override resolveSdk(): Sdk | undefined {
    const token = this.getAttribute("embed-token");
    if (!token) return super.resolveSdk();
    const key = this.getAttribute("embed-key") ?? "";
    const endpoint = this.getAttribute("embed-endpoint") ?? undefined;
    const id = [key, token, endpoint].join("|");
    if (this.embeddedWith !== id) {
      this.embedded = embedSdk(key, token, endpoint);
      this.embeddedWith = id;
    }
    return this.embedded;
  }

  override connectedCallback() {
    this.pageCard ??= cardTemplate(this); // before the first render replaces the children
    if (this.hasAttribute("embed-token") && !this.shadowRoot)
      this.attachShadow({ mode: "open" }).append(document.createElement("slot"));
    super.connectedCallback();
  }
  override disconnectedCallback() {
    super.disconnectedCallback();
    this.stopPaging?.();
  }

  protected override async render(plain: Sdk): Promise<void> {
    this.stopPaging?.();
    const n = this.seq;
    const sdk = networkInterestsSdk(plain, this); // network-interests="false": first-party signals only (RC-Q9)
    const opts = {
      ...fallbackOpts(this),
      ...anchorOpts(this),
      ...displayOpts(this),
      ...pagingOpts(this),
    };
    const paged = pagedSdk(sdk, opts);
    await super.render(levelSdk(paged.sdk)); // reports the signal level of the answer (RC-60)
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

/** The widget's view of the storage-free embed client: recommend, and feedback through `track`. */
function embedSdk(key: string, token: string, endpoint: string | undefined): Sdk {
  const embed = createEmbed({ key, token, ...(endpoint ? { endpoint } : {}), client: "widgets" });
  const kinds = {
    recommendation_shown: "shown",
    recommendation_clicked: "clicked",
    recommendation_converted: "converted",
  } as const;
  return {
    features: async () => ({}),
    async recommend(o: RecommendOpts): Promise<Recs> {
      if (!o.slot) throw new Error("an embed widget needs slot-id");
      const recs: EmbedItems = await embed.recommend({
        slot: o.slot,
        ...(o.itemId ? { itemId: o.itemId } : {}),
        ...(o.strategy ? { strategy: o.strategy } : {}),
        ...(o.limit ? { limit: o.limit } : {}),
        ...(o.fields ? { fields: o.fields } : {}),
      });
      return recs as unknown as Recs;
    },
    track(name, props = {}) {
      const kind = kinds[name as keyof typeof kinds];
      if (!kind) return; // only the recommendation events are allowed for an embed
      embed.feedback(kind, props as unknown as EmbedFeedback).catch(() => {}); // feedback never breaks the page
    },
  };
}
define("bv-recommended", BvRecommended);
