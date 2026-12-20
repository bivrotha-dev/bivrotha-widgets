import { define, type RecommendOpts, type Recs, type Sdk, Widget } from "./base";

/** What the group needs of the SDK beyond `Sdk`: the batch call, present in the SDKs that have it (RC-48). */
export type BatchSdk = Sdk & {
  recommendBatch?(o: {
    requests: RecommendOpts[];
    dedupe?: boolean;
    client?: string;
  }): Promise<{ results: Array<Recs | { error: string; message?: string }> }>;
};

interface Pending {
  o: RecommendOpts;
  resolve(r: Recs): void;
  reject(e: unknown): void;
}

const isError = (r: unknown): r is { error: string; message?: string } =>
  typeof r === "object" && r !== null && !Array.isArray(r) && "error" in r;

/**
 * The SDK the rails of a group see. The rails ask in the same tick; one `recommendBatch` call
 * answers them all, in document order (one lookup for the whole group). A lone rail, or an SDK
 * without `recommendBatch`, is asked the ordinary way (with `dedupe`, an id an earlier rail
 * showed is then left out of the later ones in the page).
 */
export class Batcher {
  private queue: Pending[] = [];
  constructor(
    private readonly sdk: BatchSdk,
    private readonly dedupe: boolean,
  ) {}

  recommend = (o: RecommendOpts): Promise<Recs> =>
    new Promise((resolve, reject) => {
      this.queue.push({ o, resolve, reject });
      if (this.queue.length === 1) setTimeout(() => void this.flush(), 0);
    });

  private async flush() {
    const rails = this.queue;
    this.queue = [];
    const sdk = this.sdk;
    if (rails.length === 1 || !sdk.recommendBatch) {
      const shown = new Set<string>();
      for (const r of rails) {
        try {
          const recs = await sdk.recommend(r.o);
          if (this.dedupe && rails.length > 1) {
            for (let n = recs.length - 1; n >= 0; n--)
              if (shown.has(recs[n]?.id ?? "")) recs.splice(n, 1);
            for (const i of recs) shown.add(i.id);
          }
          r.resolve(recs);
        } catch (e) {
          r.reject(e);
        }
      }
      return;
    }
    try {
      const answer = await sdk.recommendBatch({
        requests: rails.map(({ o: { client: _client, ...rail } }) => rail),
        dedupe: this.dedupe,
        client: "widgets",
      });
      rails.forEach((r, i) => {
        const one = answer.results[i];
        if (one === undefined) r.reject(new Error("recommend batch: no answer for this rail"));
        else if (isError(one)) r.reject(new Error(one.message ?? one.error));
        else r.resolve(one);
      });
    } catch (e) {
      for (const r of rails) r.reject(e);
    }
  }

  asSdk(): Sdk {
    const sdk = this.sdk;
    return new Proxy(sdk, {
      get: (t, key) => {
        if (key === "recommend") return this.recommend;
        const v = Reflect.get(t, key, t) as unknown;
        return typeof v === "function" ? v.bind(t) : v;
      },
    });
  }
}

/**
 * <bv-recommended-group dedupe>: the `bv-recommended` and `bv-rail` elements inside it are
 * answered by one call (POST /v1/recommend/batch, one lookup for the group) instead of one each.
 * With `dedupe` an item shows in the first rail that picks it and not again below it. Each rail
 * keeps its own attributes, `data-state`, events and reporting; a rail that fails alone shows its
 * server-rendered content and the others still render. Rails added later join the group and
 * refresh on their own.
 */
export class BvRecommendedGroup extends Widget {
  static observedAttributes = ["dedupe"];
  private watch?: MutationObserver;
  private batcher?: Batcher;

  private rails = (root: ParentNode = this) => [
    ...root.querySelectorAll<HTMLElement & { sdk?: Sdk }>("bv-recommended, bv-rail"),
  ];

  protected async render(sdk: Sdk) {
    this.batcher = new Batcher(sdk as BatchSdk, this.hasAttribute("dedupe"));
    const wired = this.batcher.asSdk();
    // set before the rails connect: they read `sdk` when they start
    for (const r of this.rails()) r.sdk = wired;
    this.watch?.disconnect();
    if (typeof MutationObserver !== "undefined") {
      this.watch = new MutationObserver((records) => {
        for (const rec of records)
          for (const n of rec.addedNodes) {
            if (!(n instanceof HTMLElement)) continue;
            const added = n.matches("bv-recommended, bv-rail")
              ? [n, ...this.rails(n)]
              : this.rails(n);
            for (const r of added as Array<HTMLElement & { sdk?: Sdk; refresh?: () => void }>) {
              r.sdk = this.batcher?.asSdk() ?? wired;
              void r.refresh?.();
            }
          }
      });
      this.watch.observe(this, { childList: true, subtree: true });
    }
    // a rail that already ran (the group was upgraded late, or `dedupe` changed) asks again through the batch
    type Rail = HTMLElement & { refresh?: () => Promise<void> };
    const ran = this.rails().filter((r) => r.dataset.state !== undefined) as Rail[];
    const later = Promise.resolve().then(() =>
      // a rail that connected before the group gave it an SDK found none and did not start
      Promise.all(
        (this.rails() as Rail[])
          .filter((r) => r.dataset.state === undefined)
          .map((r) => r.refresh?.()),
      ),
    );
    await Promise.all([...ran.map((r) => r.refresh?.()), later]);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.watch?.disconnect();
  }
}
define("bv-recommended-group", BvRecommendedGroup);
