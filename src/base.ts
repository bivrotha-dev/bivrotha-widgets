import { renderTemplate } from "@bivrotha/sdk/template";
import { itemHref } from "./mk-p46-offer-link";
import { dropBadge, formatDisplayPrice } from "./rc-p9-display";
import { exploredIds } from "./rc-p23-explored";
import { levelOfItem } from "./signal-level";

/** The recommend body the widgets send (the full body is in docs/recommendations.md). */
export interface RecommendOpts {
  slot?: string;
  catalog?: string;
  strategy?: string;
  itemId?: string;
  /** `bundle_with`: the items in the cart (the `cart-item-ids` attribute, a comma list of at most 100). */
  cartItemIds?: string[];
  /** What the visitor searched for (the `query` attribute): see docs/recommendations.md, "Search". */
  query?: string;
  /** The caller's id of the search (the `search-id` attribute), echoed on every item and event. */
  searchId?: string;
  /** The language of the reason text (the `locale` attribute). */
  locale?: string;
  limit?: number;
  /** Catalog fields to return (the `fields` attribute), so a card template can show them. */
  fields?: string[];
  /** The request's filters: `displayCurrency`, `minDropPercent` and `withinDays` come from attributes (RC-31, RC-32). */
  filters?: Record<string, unknown>;
  /** Stay inside one seller's items (the `owner` attribute). */
  scope?: { owner: string };
  /** Who is calling: the widgets send `widgets`, which the SDK sends on as `X-Bivrotha-Client: widgets/<version>`. */
  client?: string;
  /** Where the widget is shown (MK-86): the `surface` attribute, `embed` when absent. */
  surface?: string;
  /** The `nextCursor` of the answer before (RC-50): the next page of the same list; only `limit` and `fields` go with it. */
  cursor?: string;
}
/** The per-call options the widgets pass to `track`: their events carry the same surface. */
export interface TrackOpts {
  surface?: string;
}
export interface Sdk {
  features(patterns: string[]): Promise<Record<string, unknown>>;
  recommend(o: RecommendOpts): Promise<Recs>;
  track?(name: string, props?: Record<string, unknown>, opts?: TrackOpts): void;
  /** Present in the full SDK: stores attributes as stated traits (aspect values) for the visitor. */
  trait?(traits: Record<string, unknown>): void;
  /** Present in the full SDK: the visitor's profile document and stated preferences. */
  profile?(o?: { include?: string[] }): Promise<Record<string, unknown> | null>;
  preferences?: {
    /** `{definitions: true}` also returns the org's preference vocabulary (labels, groups, order). */
    get(o?: { definitions?: boolean }): Promise<Record<string, unknown> | null>;
    set(values: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    clear(o?: { source?: string }): Promise<Record<string, unknown> | null>;
  };
  /** Present in the full SDK: the visitor's consent per purpose (what the site's own consent tool set). */
  consent?(): Record<string, string>;
  /** Present in the full SDK: the remote config (`rightsPortal` is the deployment's rights host). */
  config?(): { rightsPortal?: string };
}
/**
 * What `recommend()` returns: the items, which in the browser SDK also carry the response
 * (`recs.recId`, `recs.personalized`...). Older SDKs return a plain array; each item repeats
 * recId, strategy, slot and variant, which is what the widgets fall back to.
 */
export type Recs = Item[] & {
  recId?: string | undefined;
  strategy?: string | undefined;
  slot?: string | undefined;
  variant?: string | undefined;
  /** The experiment flag a slot is bound to, and whether the subject was really assigned (RC-85). */
  flagKey?: string | undefined;
  exposed?: boolean | undefined;
  personalized?: boolean | undefined;
  fallback?: string | undefined;
  searchId?: string | undefined;
  /** The catalog the answer was read from (RC-28). */
  catalog?: string | undefined;
  /** Paged answers (RC-50): the cursor of the next page; absent on the last. */
  nextCursor?: string | undefined;
};
export interface Item {
  id: string;
  title?: string;
  url?: string;
  /** The listing a `filters.channels` answer matched (MK-72); cards link to its url. */
  offer?: { url?: string; price?: number; currency?: string; channel?: string };
  image?: string;
  /** Every image of the item (RC-30); `hover-image` on the widget swaps to the second on hover or focus. */
  images?: string[];
  imageWidth?: number;
  imageHeight?: number;
  recId?: string;
  strategy?: string;
  slot?: string;
  variant?: string;
  searchId?: string;
  reason?: { code?: string; text?: string; level?: string } | string;
  /** True on an item placed by `sponsored` (RC-69): the widget labels it. */
  sponsored?: boolean;
  /** True on an item an exposure rule's exploration position added (RC-55). */
  exploration?: boolean;
  attributes?: Record<string, unknown>;
  [k: string]: unknown;
}

/** The surface of a widget: its `surface` attribute, else `embed`. */
export const surfaceOf = (el: HTMLElement): string => el.getAttribute("surface") || "embed";

/**
 * Reads slot-id, catalog, strategy, item-id, cart-item-ids, owner, query, search-id, locale (the language of the reason text), limit and fields attributes into a
 * recommend body.
 */
export function requestOf(el: HTMLElement, limit: number): RecommendOpts {
  const o: RecommendOpts = {
    limit: Number(el.getAttribute("limit")) || limit,
    surface: surfaceOf(el),
  };
  const attrs = {
    slot: "slot-id",
    catalog: "catalog",
    strategy: "strategy",
    itemId: "item-id",
    query: "query",
    searchId: "search-id",
    locale: "locale",
  };
  for (const [k, a] of Object.entries(attrs) as [keyof typeof attrs, string][]) {
    const v = el.getAttribute(a);
    if (v) o[k] = v;
  }
  const fields = (el.getAttribute("fields") ?? "")
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);
  if (fields.length) o.fields = fields;
  const cart = (el.getAttribute("cart-item-ids") ?? "")
    .split(",")
    .map((f) => f.trim())
    .filter(Boolean);
  if (cart.length) o.cartItemIds = cart.slice(0, 100);
  const owner = el.getAttribute("owner");
  if (owner) o.scope = { owner };
  return o;
}

/**
 * recId, slot, strategy, variant and searchId: the fields every recommendation_* event carries (REC-8,
 * RC-72; searchId only for the answer to a search). The
 * widgets keep the camelCase names of the recommend answer; the edge accepts them as the
 * `recommendation_id`, `item_ids`, `viewed_item_ids` and `item_id` of the vocabulary.
 */
export interface Feedback {
  recId: string | undefined;
  slot: string | undefined;
  strategy: string | undefined;
  variant: string | undefined;
  searchId: string | undefined;
  /** The catalog the answer was read from (RC-28): the events count in that catalog only. */
  catalog: string | undefined;
}
export const feedback = (items: Recs, slot: string | undefined): Feedback => {
  const first = items[0];
  return {
    recId: items.recId ?? first?.recId,
    slot: items.slot ?? first?.slot ?? slot,
    strategy: items.strategy ?? first?.strategy,
    variant: items.variant ?? first?.variant,
    searchId: items.searchId ?? first?.searchId,
    catalog: items.catalog ?? (first?.catalog as string | undefined),
  };
};

/**
 * Sends `$exposure {flag, variant}` once per answer of a slot bound to an experiment, whichever
 * arm the subject is in and whether or not it has items (RC-85): the arm that shows nothing
 * (strategy none) is counted only by it, so the experiment readout compares a rail with no rail.
 * Only a really assigned subject (`exposed`) sends it.
 */
export function reportExposure(items: Recs, sdk: Sdk): void {
  if (!sdk.track || !items.exposed || !items.flagKey || !items.variant) return;
  sdk.track("$exposure", { flag: items.flagKey, variant: items.variant });
}

/**
 * Reports `recommendation_shown` when the first item is at least half visible (immediately, with
 * no viewability, where IntersectionObserver is missing). Each item is observed on its own
 * (RC-82): the first event carries `viewedItemIds`, the ids in view by then, and when the page is
 * hidden or left, one more `recommendation_shown` with the same `recId` and only `viewedItemIds`
 * adds the ones that came into view later. A second event is needed because an event id is
 * counted once; the engine joins it to the first. `onSent` runs after the first event is sent.
 * Returns a function that cancels what is still waiting (the observer and the page listeners).
 */
export function reportShown(
  host: HTMLElement,
  items: Recs,
  sdk: Sdk,
  slot?: string,
  onSent?: () => void,
): () => void {
  if (!sdk.track || !items.length) return () => {};
  const everyId = items.map((i) => i.id);
  // RC-69: a sponsored item is its own list, so the report keeps it out of the organic counts
  const paid = items.filter((i) => i.sponsored).map((i) => i.id);
  const itemIds = paid.length ? everyId.filter((id) => !paid.includes(id)) : everyId;
  const explored = exploredIds(items);
  const send = (extra: Record<string, unknown>) =>
    sdk.track?.(
      "recommendation_shown",
      {
        ...feedback(items, slot),
        ...extra,
        ...(paid.length && extra.itemIds ? { sponsoredItemIds: paid } : {}),
        ...(explored.length && extra.itemIds ? { exploredItemIds: explored } : {}),
      },
      { surface: surfaceOf(host) },
    );
  // an embed widget (MK-83) paints into its shadow root
  const cards = [...(host.shadowRoot ?? host).querySelectorAll("[data-bv-item]")];
  if (typeof IntersectionObserver === "undefined" || !cards.length) {
    send({ itemIds });
    onSent?.();
    return () => {};
  }
  const seen = new Set<number>(); // positions that were at least half visible
  let reported = -1; // how many of them the last event carried; -1 until the first event is sent
  const viewed = () => [...seen].sort((a, b) => a - b).flatMap((i) => everyId[i] ?? []);
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const at = cards.indexOf(e.target as HTMLLIElement);
        if (e.isIntersecting && at >= 0) seen.add(at);
      }
      if (reported < 0 && seen.size) {
        reported = seen.size;
        send({ itemIds, viewedItemIds: viewed() });
        onSent?.();
      }
    },
    { threshold: 0.5 },
  );
  for (const c of cards) io.observe(c);
  const flush = () => {
    if (reported < 0 || seen.size <= reported) return;
    reported = seen.size;
    send({ viewedItemIds: viewed() });
  };
  const onHide = () => {
    if (document.visibilityState === "hidden") flush();
  };
  document.addEventListener("visibilitychange", onHide);
  globalThis.addEventListener("pagehide", flush);
  return () => {
    io.disconnect();
    document.removeEventListener("visibilitychange", onHide);
    globalThis.removeEventListener("pagehide", flush);
  };
}

type Global = { bivrotha?: Sdk };

/**
 * Base of every element. The SDK is injected via the `sdk` property, else read from
 * `window.bivrotha`. `data-state` is loading | ready | empty | error; the server-rendered children
 * stay when there is no SDK, no result or an error. Subclasses with `observedAttributes` re-render
 * when one changes; `refresh()` re-renders on demand.
 */
export abstract class Widget extends HTMLElement {
  sdk?: Sdk;
  /** Counts renders: a render that finds it changed after an await was superseded and must stop. */
  protected seq = 0;
  private live = false;
  private original?: Node[];
  private painted = false;
  protected abstract render(sdk: Sdk): Promise<void>;

  connectedCallback() {
    this.live = true;
    this.original ??= [...this.childNodes];
    void this.load();
  }
  disconnectedCallback() {
    this.live = false;
  }
  attributeChangedCallback(_name: string, before: string | null, after: string | null) {
    if (this.live && before !== after) void this.load();
  }
  /** Fetches and renders again (after the page changed what the element should show). */
  refresh(): Promise<void> {
    return this.load();
  }

  /** Dispatches a bubbling, composed DOM event from the element. */
  protected emit<T>(name: string, detail: T, cancelable = false): CustomEvent<T> {
    const e = new CustomEvent(name, { detail, bubbles: true, composed: true, cancelable });
    this.dispatchEvent(e);
    return e;
  }
  /** Marks the children as replaced, so empty and error put the server-rendered ones back. */
  protected markPainted() {
    this.painted = true;
  }
  protected restore() {
    if (this.painted && this.original) {
      if (this.shadowRoot) this.shadowRoot.replaceChildren(document.createElement("slot"));
      else this.replaceChildren(...this.original);
    }
    this.painted = false;
  }
  /** The SDK this element talks to: the injected one, else `window.bivrotha`. */
  protected resolveSdk(): Sdk | undefined {
    return this.sdk ?? (globalThis as Global).bivrotha;
  }

  private async load() {
    const sdk = this.resolveSdk();
    if (!sdk) return;
    const n = ++this.seq;
    this.dataset.state = "loading";
    try {
      await this.render(sdk);
      if (n === this.seq && this.dataset.state === "loading") this.dataset.state = "ready";
    } catch (error) {
      if (n !== this.seq) return;
      // Failure (no consent, network) leaves the server-rendered fallback content in place.
      this.restore();
      this.dataset.state = "error";
      this.emit("bv:error", { error });
    }
  }
}

const SAFE = /^(https?:\/\/|\/(?!\/))/i;
export const safeUrl = (u: unknown): string | undefined =>
  typeof u === "string" && SAFE.test(u) ? u : undefined;

/** The item as a card template sees it: `reason` is its text, `attributes.<name>` is `attr_<name>`. */
export function cardFields(it: Item): Record<string, unknown> {
  const { attributes, reason, ...rest } = it;
  const out: Record<string, unknown> = { ...rest };
  if (reason !== undefined) out.reason = typeof reason === "string" ? reason : reason.text;
  if (attributes && typeof attributes === "object")
    for (const [k, v] of Object.entries(attributes)) out[`attr_${k}`] = v;
  return out;
}

/** Builds the built-in card list with DOM APIs only (no innerHTML). */
function builtInCards(items: Item[], hover = false): HTMLUListElement {
  const ul = document.createElement("ul");
  ul.className = "bv-list";
  for (const [position, it] of items.entries()) {
    const li = document.createElement("li");
    li.className = "bv-item";
    li.setAttribute("data-bv-item", it.id);
    li.dataset.position = String(position);
    const a = document.createElement("a");
    a.className = "bv-link";
    const href = safeUrl(itemHref(it));
    if (href) a.href = href;
    const img = safeUrl(it.image);
    if (img) {
      const i = document.createElement("img");
      i.className = "bv-image";
      i.src = img;
      i.alt = "";
      i.loading = "lazy";
      // the stated size reserves the space, so the page does not jump when the image arrives (RC-30)
      const w = Number(it.imageWidth);
      const h = Number(it.imageHeight);
      if (w > 0 && h > 0) {
        i.width = w;
        i.height = h;
      }
      // hover-image: the second image of the item shows while the card is hovered or focused
      const second = hover && Array.isArray(it.images) ? safeUrl(it.images[1]) : undefined;
      if (second) {
        const swap = (to: string) => () => {
          i.src = to;
        };
        for (const [on, off] of [
          ["mouseenter", "mouseleave"],
          ["focusin", "focusout"],
        ] as const) {
          a.addEventListener(on, swap(second));
          a.addEventListener(off, swap(img));
        }
      }
      a.append(i);
    }
    const t = document.createElement("span");
    t.className = "bv-title";
    t.textContent = String(it.title ?? it.id);
    a.append(t);
    // RC-31: with a display currency the price the visitor reads is in it (indicative, never a charge)
    if (typeof it.displayPrice === "number") {
      const p = document.createElement("span");
      p.className = "bv-price";
      p.setAttribute("data-bv-display-price", "");
      p.textContent = formatDisplayPrice(it.displayPrice, it.displayCurrency);
      a.append(p);
    }
    li.append(a);
    ul.append(li);
  }
  return ul;
}

/** What the cards of a list carry beyond the item itself (RC-68, RC-69). */
export interface CardOptions {
  /** The text of the label on a sponsored card; never empty. */
  sponsoredLabel?: string;
  /** Adds a "Not interested" button to every card. */
  dismissLabel?: string;
  /** `hover-image` (RC-30): the second image of the item shows while the card is hovered or focused. */
  hoverImage?: boolean;
  /** `show-drop` (RC-32): a card whose item has a `dropPercent` carries a `-30%` badge. */
  showDrop?: boolean;
}

/** Default label of a sponsored card. */
export const SPONSORED_LABEL = "Sponsored";
/** Default text of the dismiss button. */
export const DISMISS_LABEL = "Not interested";

/**
 * The card options of a recommend widget: `sponsored-label` (default: the translated reason text of
 * the item, else "Sponsored"; an empty value is the default, a sponsored card is never unlabelled) and
 * `dismissible` (with `dismiss-label`). An embed widget (MK-83) has no way to send a dismissal, so it
 * shows no button.
 */
export function cardOptions(el: HTMLElement): CardOptions {
  const label = el.getAttribute("sponsored-label")?.trim();
  const dismissible =
    el.hasAttribute("dismissible") &&
    el.getAttribute("dismissible")?.trim().toLowerCase() !== "false" &&
    !el.hasAttribute("embed-token");
  return {
    ...(el.hasAttribute("hover-image") ? { hoverImage: true } : {}),
    ...(el.hasAttribute("show-drop") &&
    el.getAttribute("show-drop")?.trim().toLowerCase() !== "false"
      ? { showDrop: true }
      : {}),
    ...(label ? { sponsoredLabel: label } : {}),
    ...(dismissible
      ? { dismissLabel: el.getAttribute("dismiss-label")?.trim() || DISMISS_LABEL }
      : {}),
  };
}

/** Puts the Sponsored label and the dismiss button on the cards that need them. */
function decorateCards(host: HTMLElement | ShadowRoot, items: Item[], o: CardOptions) {
  const cards = [...host.querySelectorAll<HTMLElement>("[data-bv-item]")];
  for (const [i, it] of items.entries()) {
    const card = cards[i];
    if (!card) continue;
    if (it.sponsored && !card.querySelector("[data-bv-sponsored]")) {
      const reason =
        typeof it.reason === "object" && it.reason?.code === "sponsored" ? it.reason.text : "";
      const tag = document.createElement("span");
      tag.className = "bv-sponsored";
      tag.setAttribute("data-bv-sponsored", "");
      tag.textContent = o.sponsoredLabel || reason || SPONSORED_LABEL;
      card.prepend(tag);
    }
    const badge = o.showDrop ? dropBadge(it.dropPercent) : undefined;
    if (badge && !card.querySelector("[data-bv-drop]")) {
      const tag = document.createElement("span");
      tag.className = "bv-drop";
      tag.setAttribute("data-bv-drop", "");
      tag.textContent = badge;
      card.prepend(tag);
    }
    if (o.dismissLabel && !card.querySelector("[data-bv-dismiss]")) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "bv-dismiss";
      b.setAttribute("data-bv-dismiss", "");
      b.setAttribute("data-bv-ignore", ""); // not a click on the item
      b.textContent = o.dismissLabel;
      card.append(b);
    }
  }
}

/**
 * Writes the items into the host: once per item from the site's `<template data-card>` when it has
 * one (`{field}` in attributes, `[data-bv-field]` text, URLs scheme-checked, `on*` removed), else
 * the built-in list.
 */
export function renderItems(
  host: HTMLElement | ShadowRoot,
  items: Item[],
  card?: HTMLTemplateElement,
  options: CardOptions = {},
) {
  host.replaceChildren(
    card ? renderTemplate(card, items.map(cardFields)) : builtInCards(items, options.hoverImage),
  );
  decorateCards(host, items, options);
  styleOnce(typeof ShadowRoot !== "undefined" && host instanceof ShadowRoot ? host : undefined);
}

/** The host's direct child `<template data-card>`, if any. */
export const cardTemplate = (host: HTMLElement) =>
  [...host.children].find((c) => c.tagName === "TEMPLATE" && c.hasAttribute("data-card")) as
    | HTMLTemplateElement
    | undefined;

// Zero-specificity rules (:where) so the page's own CSS always wins; the custom properties are the
// documented contract. Skipped where constructable stylesheets are missing: the list is then plain.
const CSS = `:where(bv-recommended,bv-rail) .bv-list{list-style:none;margin:0;padding:0;display:grid;gap:var(--bv-gap,12px)}
:where(bv-recommended) .bv-list{grid-template-columns:repeat(var(--bv-columns,auto-fill),minmax(min(var(--bv-card-width,160px),100%),1fr))}
:where(bv-rail) .bv-list{grid-auto-flow:column;grid-auto-columns:var(--bv-card-width,160px)}
:where(bv-recommended,bv-rail) .bv-link{display:block;color:inherit;text-decoration:none}
:where(bv-recommended,bv-rail) .bv-image{display:block;width:100%;aspect-ratio:var(--bv-image-ratio,1/1);object-fit:cover}
:where(bv-recommended,bv-rail) .bv-sponsored{display:block;font-size:var(--bv-sponsored-size,.75em);opacity:.75}
:where(bv-recommended,bv-rail) .bv-drop{display:inline-block;font-size:var(--bv-drop-size,.75em);font-weight:600}
:where(bv-recommended,bv-rail) .bv-price{display:block}
:where(bv-recommended,bv-rail) .bv-dismiss{cursor:pointer}`;
// In a shadow root the host's tag is not part of the tree, so the rules of bv-recommended (the only
// widget with an embed mode) lose their prefix.
const SHADOW_CSS = CSS.split("\n")
  .filter((l) => l.includes("bv-recommended"))
  .join("\n")
  .replaceAll(/:where\([a-z,-]+\) /g, "");
let sheet: CSSStyleSheet | undefined;
let shadowSheet: CSSStyleSheet | undefined;
function styleOnce(root?: ShadowRoot) {
  try {
    if (root) {
      if (!shadowSheet) {
        shadowSheet = new CSSStyleSheet();
        shadowSheet.replaceSync(SHADOW_CSS);
      }
      if (!root.adoptedStyleSheets.includes(shadowSheet))
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, shadowSheet];
      return;
    }
    if (!sheet) {
      sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
    }
    if (!document.adoptedStyleSheets.includes(sheet))
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
  } catch {
    // no constructable stylesheets: the built-in list stays unstyled
  }
}

/**
 * The shared part of bv-recommended and bv-rail: fetch, render, report. Click detection is on the
 * nearest `[data-bv-item]` (the card root the widget marks), so a template's own link counts and an
 * element inside the card with `data-bv-ignore` (a save button) does not.
 */
export abstract class RecommendWidget extends Widget {
  static observedAttributes = [
    "slot-id",
    "catalog",
    "strategy",
    "item-id",
    "cart-item-ids",
    "query",
    "search-id",
    "locale",
    "limit",
    "fields",
    "hover-image",
    "dismissible",
    "dismiss-label",
    "sponsored-label",
  ];
  protected abstract readonly defaultLimit: number;
  private card?: HTMLTemplateElement | undefined;
  /** The cards shown, in order; a paged list appends each page (RC-50). */
  protected items: Item[] = [];
  private meta: Feedback = {
    recId: undefined,
    slot: undefined,
    strategy: undefined,
    variant: undefined,
    searchId: undefined,
    catalog: undefined,
  };
  private stopShown?: () => void;

  constructor() {
    super();
    this.addEventListener("click", (e) => this.clicked(e));
  }
  connectedCallback() {
    this.card ??= cardTemplate(this); // before the first render replaces the children
    super.connectedCallback();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.stopShown?.();
  }
  /** Runs after the cards are written (the rail adds its heading). */
  protected decorate() {}

  protected async render(sdk: Sdk): Promise<void> {
    const n = this.seq;
    const req = requestOf(this, this.defaultLimit);
    const recs = await sdk.recommend({ ...req, client: "widgets" });
    if (n !== this.seq) return; // a newer render took over
    this.stopShown?.();
    this.items = [...recs];
    this.meta = feedback(recs, req.slot);
    reportExposure(recs, sdk);
    if (!recs.length) {
      // nothing to render and no recommendation_shown: the show-nothing arm
      this.restore();
      this.dataset.state = "empty";
      this.emit("bv:empty", { slot: this.meta.slot, fallback: recs.fallback });
      return;
    }
    renderItems(this.shadowRoot ?? this, this.items, this.card, cardOptions(this));
    this.markPainted();
    this.decorate();
    this.dataset.state = "ready";
    const detail = { items: this.items, ...this.meta, personalized: recs.personalized };
    this.emit("bv:rendered", detail);
    this.stopShown = reportShown(this, recs, sdk, req.slot, () => this.emit("bv:shown", detail));
  }

  /**
   * "Not interested" (RC-68): the card goes, focus moves to a neighbour, and `recommendation_dismissed`
   * tells the edge, which keeps the item out of this visitor's lists from then on. The list is not
   * refilled and nothing is shown or counted again for the removed card.
   */
  private dismiss(card: Element, item: Item) {
    const next = card.nextElementSibling ?? card.previousElementSibling;
    const hadFocus = card.contains(document.activeElement);
    card.remove();
    this.items = this.items.filter((i) => i !== item);
    if (hadFocus) (next?.querySelector<HTMLElement>("a,button") ?? null)?.focus();
    this.resolveSdk()?.track?.(
      "recommendation_dismissed",
      {
        recId: this.meta.recId,
        itemId: item.id,
        slot: this.meta.slot,
        strategy:
          this.meta.strategy === "mix" && item.strategy ? item.strategy : this.meta.strategy,
        variant: this.meta.variant,
        scope: "item",
      },
      { surface: surfaceOf(this) },
    );
    this.emit("bv:dismiss", { item });
  }

  private clicked(e: Event) {
    // inside a shadow root (embed mode) the listener on the host sees the host as target
    const target = ((this.shadowRoot && e.composedPath?.()[0]) || e.target) as Element | null;
    const card = target?.closest?.("[data-bv-item]");
    if (!card || !(this.shadowRoot ?? this).contains(card)) return;
    const id = card.getAttribute("data-bv-item");
    const item = this.items.find((i) => i.id === id);
    const dismiss = target?.closest?.("[data-bv-dismiss]");
    if (dismiss && card.contains(dismiss)) {
      if (item) this.dismiss(card, item);
      return;
    }
    const skip = target?.closest?.("[data-bv-ignore]");
    if (skip && card.contains(skip)) return;
    if (!item) return;
    this.resolveSdk()?.track?.(
      "recommendation_clicked",
      {
        ...this.meta,
        // in a blended list the click belongs to the component that supplied the item (RC-58)
        strategy:
          this.meta.strategy === "mix" && item.strategy ? item.strategy : this.meta.strategy,
        itemId: id,
        position: this.items.indexOf(item), // 0-based rank in the answer
        ...levelOfItem(item), // the item's own signal level, also for a later page (RC-60)
        ...(item.sponsored ? { sponsored: true } : {}),
      },
      { surface: surfaceOf(this) },
    );
    const ev = this.emit("bv:click", { item, originalEvent: e }, true);
    if (ev.defaultPrevented) e.preventDefault();
  }
}

export const define = (name: string, ctor: CustomElementConstructor) => {
  if (!customElements.get(name)) customElements.define(name, ctor);
};
