import {
  cardOptions,
  feedback,
  type Item,
  type RecommendOpts,
  type Recs,
  renderItems,
  reportShown,
  type Sdk,
  surfaceOf,
  type TrackOpts,
} from "./base";

/**
 * Paging and blending for bv-recommended (RC-50, RC-58): the attributes, the loader that adds the
 * next page when the end of the list scrolls into view, and the feedback of a blended list.
 */

/** One component of the request's `mix`. */
export interface MixEntry {
  strategy: string;
  share: number;
}

/** The request fields these attributes set. */
export interface PagingOpts {
  paging?: boolean;
  mix?: MixEntry[];
}

/** Attributes the options come from; a widget lists them in `observedAttributes` so a change re-renders. */
export const PAGING_ATTRIBUTES = ["paging", "mix"];

/**
 * `paging` (present: the list is stored and the next page is loaded when the end scrolls into view;
 * `paging="false"` turns a slot's default off) and `mix="for_you:0.6,price_dropped:0.2,newest:0.2"`
 * (2 to 5 `strategy:share` pairs; an entry that is not a strategy and a positive number is left out,
 * and fewer than two entries send no mix). An attribute that is not there sends nothing, so the
 * slot's own defaults apply.
 */
export function pagingOpts(el: HTMLElement): PagingOpts {
  const o: PagingOpts = {};
  const p = el.getAttribute("paging");
  if (p !== null) o.paging = p.trim().toLowerCase() !== "false";
  const m = el.getAttribute("mix");
  if (m !== null) {
    const mix: MixEntry[] = [];
    for (const part of m.split(",")) {
      const [strategy = "", share = ""] = part.split(":").map((s) => s.trim());
      const n = Number(share);
      if (/^[a-z][a-z0-9_-]*$/i.test(strategy) && share !== "" && Number.isFinite(n) && n > 0)
        mix.push({ strategy, share: n });
    }
    if (mix.length >= 2) o.mix = mix.slice(0, 5);
  }
  return o;
}

/**
 * The strategy a feedback event of this item carries: in a blended list (`strategy: "mix"`) the
 * component that supplied the item, so the report splits the slot by component; otherwise the
 * answer's own strategy.
 */
export const feedbackStrategy = (item: Item, answer: string | undefined): string | undefined =>
  answer === "mix" && item.strategy ? item.strategy : answer;

/**
 * Reports `recommendation_shown` for the list. A blended list sends one per component, each with
 * that component's `itemIds` and strategy, so the existing report (per slot, strategy and variant)
 * splits the slot by component with no schema change; any other list sends the one event
 * `reportShown` sends. Returns what cancels the watching.
 */
export function reportShownByComponent(
  host: HTMLElement,
  items: Recs,
  sdk: Sdk,
  slot?: string,
  onSent?: () => void,
): () => void {
  const meta = feedback(items, slot);
  if (meta.strategy !== "mix") return reportShown(host, items, sdk, slot, onSent);
  const cards = [...host.querySelectorAll("[data-bv-item]")];
  const groups = new Map<string, number[]>();
  items.forEach((it, at) => {
    const s = feedbackStrategy(it, meta.strategy) ?? "mix";
    groups.set(s, [...(groups.get(s) ?? []), at]);
  });
  const stops: Array<() => void> = [];
  let first = true;
  for (const [strategy, at] of groups) {
    const group = Object.assign(
      at.flatMap((i) => items[i] ?? []),
      {
        recId: meta.recId,
        slot: meta.slot,
        variant: meta.variant,
        searchId: meta.searchId,
        catalog: meta.catalog,
        strategy,
      },
    ) as Recs;
    // reportShown reads its cards from the host: give it this component's cards only
    const part = {
      querySelectorAll: () => at.flatMap((i) => cards[i] ?? []),
      getAttribute: (n: string) => host.getAttribute(n),
    } as unknown as HTMLElement;
    const done = first ? onSent : undefined;
    first = false;
    stops.push(reportShown(part, group, sdk, slot, done));
  }
  return () => {
    for (const stop of stops) stop();
  };
}

/** What the loader needs from the widget. */
export interface PagerHost {
  /** The element the list is in. */
  el: HTMLElement;
  sdk: Sdk;
  slot?: string | undefined;
  /** The widget's `<template data-card>`, read before the first render replaced its children. */
  card?: HTMLTemplateElement | undefined;
  /** Asks for the page after `cursor` (the SDK's own `recommend` with `cursor` and the page size). */
  next(cursor: string): Promise<Recs>;
  /** Called with the items of every page that was added, after they are in the list. */
  onPage?(items: Item[], page: number): void;
}

/**
 * Loads the next page when the end of the list comes into view. A sentinel after the list is
 * watched; while a page loads no other is asked for, a failed or empty page stops the loader (the
 * server-rendered list stays as it is) and the last page (no `nextCursor`) removes the sentinel.
 * Each added page reports its own `recommendation_shown` with the answer's `recId`. Without
 * IntersectionObserver the first call is the only page. Returns what stops it.
 */
export function startPaging(
  h: PagerHost,
  firstCursor: string | undefined,
  initial: Item[],
): () => void {
  if (!firstCursor || typeof IntersectionObserver === "undefined") return () => {};
  const sentinel = document.createElement("div");
  sentinel.setAttribute("data-bv-sentinel", "");
  sentinel.setAttribute("aria-hidden", "true");
  h.el.append(sentinel);
  let cursor: string | undefined = firstCursor;
  let shown = initial.length;
  let page = 1;
  let busy = false;
  let stopped = false;
  const stops: Array<() => void> = [];
  const finish = () => {
    stopped = true;
    io.disconnect();
    sentinel.remove();
  };
  const load = async () => {
    if (busy || stopped || !cursor) return;
    busy = true;
    try {
      const recs = await h.next(cursor);
      if (stopped) return;
      if (!recs.length) return finish();
      // render the page on its own, report it there, then move its cards into the list
      const tmp = document.createElement("div");
      tmp.setAttribute("surface", surfaceOf(h.el));
      renderItems(tmp, [...recs], h.card, cardOptions(h.el));
      for (const c of tmp.querySelectorAll<HTMLElement>("[data-bv-item]")) {
        const at = c.dataset.position;
        if (at !== undefined) c.dataset.position = String(shown + Number(at));
      }
      stops.push(reportShownByComponent(tmp, recs, h.sdk, h.slot));
      const list = h.el.querySelector("ul.bv-list");
      const added = tmp.querySelector("ul.bv-list");
      if (list && added) list.append(...added.children);
      else sentinel.before(...tmp.childNodes);
      shown += recs.length;
      page += 1;
      h.onPage?.([...recs], page);
      cursor = recs.nextCursor;
      if (!cursor) finish();
    } catch {
      finish(); // the list that is there stays; a reload starts again
    } finally {
      busy = false;
    }
  };
  const io = new IntersectionObserver((entries) => {
    if (entries.some((e) => e.isIntersecting)) void load();
  });
  io.observe(sentinel);
  return () => {
    finish();
    for (const stop of stops) stop();
  };
}

/**
 * The SDK as the paged and blended widget uses it: `extra` is added to every recommend body, the
 * last answer is kept (`last()`, for its `nextCursor`), and a `recommendation_shown` of a blended
 * answer is sent once per component, each with that component's items. Every other call is the
 * SDK's own.
 */
export function pagedSdk(
  sdk: Sdk,
  extra: Partial<RecommendOpts> & PagingOpts,
): { sdk: Sdk; last(): Recs | undefined } {
  let last: Recs | undefined;
  const wrapped = new Proxy(sdk, {
    get(target, key) {
      if (key === "recommend")
        return async (o: RecommendOpts) => {
          last = await target.recommend({ ...o, ...extra });
          return last;
        };
      if (key === "track" && target.track)
        return (...args: [string, Record<string, unknown>?, TrackOpts?]) => {
          const [name, props, opts] = args;
          const by = new Map((last ?? []).map((i) => [i.id, i.strategy]));
          // anything but a mix's recommendation_shown is forwarded exactly as called
          if (name !== "recommendation_shown" || last?.strategy !== "mix" || !props)
            return target.track?.(...args);
          const groups = new Map<string, Record<string, string[]>>();
          for (const field of ["itemIds", "viewedItemIds"] as const)
            for (const id of (props[field] as string[] | undefined) ?? []) {
              const s = by.get(id) ?? "mix";
              const g = groups.get(s) ?? {};
              g[field] = [...(g[field] ?? []), id];
              groups.set(s, g);
            }
          if (!groups.size) return target.track?.(name, props, opts);
          for (const [strategy, g] of groups)
            target.track?.(name, { ...props, ...g, strategy }, opts);
        };
      const v = Reflect.get(target, key, target) as unknown;
      return typeof v === "function" ? v.bind(target) : v;
    },
  });
  return { sdk: wrapped, last: () => last };
}
