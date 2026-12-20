import { createEmbed, type EmbedFeedback, type EmbedItems } from "@bivrotha/sdk/embed";
import { define, type RecommendOpts, RecommendWidget, type Recs, type Sdk } from "./base";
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
 *
 * On a page of another site (MK-83): `<bv-recommended embed-key="bvp_..." embed-token="e1...."
 * slot-id="more-from-shop" strategy="similar" item-id="sku-1">` needs no SDK on the page and no
 * storage: it uses `@bivrotha/sdk/embed`, sends no id, and draws in a shadow root so the host
 * page's CSS does not reach it (light children show until the first cards arrive and again when
 * there are none). `embed-endpoint` overrides the edge URL. Set the attributes before the element
 * is connected.
 */
export class BvRecommended extends RecommendWidget {
  static observedAttributes = [
    ...RecommendWidget.observedAttributes,
    ...FALLBACK_ATTRIBUTES,
    "embed-token",
    "embed-key",
    "embed-endpoint",
  ];
  protected readonly defaultLimit = 6;
  private embedded?: Sdk;
  private embeddedWith = "";

  override connectedCallback() {
    if (this.hasAttribute("embed-token") && !this.shadowRoot)
      this.attachShadow({ mode: "open" }).append(document.createElement("slot"));
    super.connectedCallback();
  }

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

  protected override render(sdk: Sdk) {
    return super.render(withOptions(sdk, fallbackOpts(this)));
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
