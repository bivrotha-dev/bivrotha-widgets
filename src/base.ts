/** The recommend body the widgets send (the full body is in docs/recommendations.md). */
export interface RecommendOpts {
  slot?: string;
  catalog?: string;
  strategy?: string;
  itemId?: string;
  limit?: number;
}
export interface Sdk {
  features(patterns: string[]): Promise<Record<string, unknown>>;
  recommend(o: RecommendOpts): Promise<Item[]>;
  track?(name: string, props?: Record<string, unknown>): void;
  /** Present in the full SDK: the visitor's profile document and stated preferences. */
  profile?(o?: { include?: string[] }): Promise<Record<string, unknown> | null>;
  preferences?: {
    get(): Promise<Record<string, unknown> | null>;
    set(values: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    clear(): Promise<Record<string, unknown> | null>;
  };
  /** Present in the full SDK: the remote config (`rightsPortal` is the deployment's rights host). */
  config?(): { rightsPortal?: string };
}
export interface Item {
  id: string;
  title?: string;
  url?: string;
  image?: string;
  recId?: string;
  strategy?: string;
  slot?: string;
  variant?: string;
  [k: string]: unknown;
}

/** Reads slot-id, catalog, strategy, item-id and limit attributes into a recommend body. */
export function requestOf(el: HTMLElement, limit: number): RecommendOpts {
  const o: RecommendOpts = { limit: Number(el.getAttribute("limit")) || limit };
  const attrs = { slot: "slot-id", catalog: "catalog", strategy: "strategy", itemId: "item-id" };
  for (const [k, a] of Object.entries(attrs) as [keyof typeof attrs, string][]) {
    const v = el.getAttribute(a);
    if (v) o[k] = v;
  }
  return o;
}

/**
 * recId, slot, strategy and variant: the fields every recommendation_* event carries (REC-8). The
 * widgets keep the camelCase names of the recommend answer; the edge accepts them as the
 * `recommendation_id`, `item_ids`, `viewed_item_ids` and `item_id` of the vocabulary.
 */
const feedback = (items: Item[], slot: string | undefined) => {
  const first = items[0];
  return {
    recId: first?.recId,
    slot: first?.slot ?? slot,
    strategy: first?.strategy,
    variant: first?.variant,
  };
};

/**
 * Reports `recommendation_shown` when the first item is at least half visible (immediately, with
 * no viewability, where IntersectionObserver is missing). Each item is observed on its own
 * (RC-82): the first event carries `viewedItemIds`, the ids in view by then, and when the page is
 * hidden or left, one more `recommendation_shown` with the same `recId` and only `viewedItemIds`
 * adds the ones that came into view later. A second event is needed because an event id is
 * counted once; the engine joins it to the first.
 */
export function reportShown(host: HTMLElement, items: Item[], sdk: Sdk, slot?: string) {
  if (!sdk.track || !items.length) return;
  const itemIds = items.map((i) => i.id);
  const send = (extra: Record<string, unknown>) =>
    sdk.track?.("recommendation_shown", { ...feedback(items, slot), ...extra });
  const cards = [...host.querySelectorAll("li")];
  if (typeof IntersectionObserver === "undefined" || !cards.length) {
    send({ itemIds });
    return;
  }
  const seen = new Set<number>(); // positions that were at least half visible
  let reported = -1; // how many of them the last event carried; -1 until the first event is sent
  const viewed = () => [...seen].sort((a, b) => a - b).flatMap((i) => itemIds[i] ?? []);
  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const at = cards.indexOf(e.target as HTMLLIElement);
        if (e.isIntersecting && at >= 0) seen.add(at);
      }
      if (reported < 0 && seen.size) {
        reported = seen.size;
        send({ itemIds, viewedItemIds: viewed() });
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
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  globalThis.addEventListener("pagehide", flush);
}

/** The SDK is injected via the `sdk` property, else read from `window.bivrotha`. */
export abstract class Widget extends HTMLElement {
  sdk?: Sdk;
  protected abstract render(sdk: Sdk): Promise<void>;
  connectedCallback() {
    const sdk = this.sdk ?? (globalThis as { bivrotha?: Sdk }).bivrotha;
    if (!sdk) return;
    // Failure (no consent, network) leaves the server-rendered fallback content untouched.
    this.render(sdk).catch(() => {
      this.dataset.state = "error";
    });
  }
}

const SAFE = /^(https?:\/\/|\/(?!\/))/i;
export const safeUrl = (u: unknown): string | undefined =>
  typeof u === "string" && SAFE.test(u) ? u : undefined;

/** Builds a list of item cards with DOM APIs only (no innerHTML). */
export function renderItems(host: HTMLElement, items: Item[], sdk: Sdk, slot?: string) {
  const ul = document.createElement("ul");
  for (const [position, it] of items.entries()) {
    const li = document.createElement("li");
    li.dataset.position = String(position);
    const a = document.createElement("a");
    const href = safeUrl(it.url);
    if (href) a.href = href;
    const img = safeUrl(it.image);
    if (img) {
      const i = document.createElement("img");
      i.src = img;
      i.alt = "";
      i.loading = "lazy";
      a.append(i);
    }
    const t = document.createElement("span");
    t.textContent = String(it.title ?? it.id);
    a.append(t);
    a.addEventListener("click", () =>
      sdk.track?.("recommendation_clicked", {
        ...feedback(items, slot),
        itemId: it.id,
        position, // 0-based rank in the answer
      }),
    );
    li.append(a);
    ul.append(li);
  }
  host.replaceChildren(ul);
}

export const define = (name: string, ctor: CustomElementConstructor) => {
  if (!customElements.get(name)) customElements.define(name, ctor);
};
