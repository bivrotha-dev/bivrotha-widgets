import "../src/recommended";
import { beforeEach, expect, test, vi } from "vitest";
import { type Item, type Recs, renderItems, type Sdk } from "../src/base";
import {
  feedbackStrategy,
  pagingOpts,
  reportShownByComponent,
  startPaging,
} from "../src/recommend-paging";

const tick = () => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  document.body.innerHTML = "";
  vi.stubGlobal("IntersectionObserver", undefined);
});

const attrs = (a: Record<string, string>) => {
  const el = document.createElement("div");
  for (const [k, v] of Object.entries(a)) el.setAttribute(k, v);
  return el;
};

const recs = (items: Item[], extra: Record<string, unknown> = {}): Recs =>
  Object.assign(items, { recId: "r1", slot: "home" }, extra) as Recs;

test("paging and mix attributes become request fields (RC-50, RC-58)", () => {
  expect(pagingOpts(attrs({}))).toEqual({});
  expect(pagingOpts(attrs({ paging: "" }))).toEqual({ paging: true });
  expect(pagingOpts(attrs({ paging: "false" }))).toEqual({ paging: false });
  expect(pagingOpts(attrs({ mix: "for_you:0.6, price_dropped:0.2,newest:0.2" }))).toEqual({
    mix: [
      { strategy: "for_you", share: 0.6 },
      { strategy: "price_dropped", share: 0.2 },
      { strategy: "newest", share: 0.2 },
    ],
  });
  // a bad entry is left out; fewer than two entries send no mix
  expect(pagingOpts(attrs({ mix: "for_you:0.6,newest:zero,popular:-1" }))).toEqual({});
  expect(pagingOpts(attrs({ mix: "newest:1,popular:2,trending:1" })).mix).toHaveLength(3);
});

test("a blended list's feedback names the component of each item", () => {
  expect(feedbackStrategy({ id: "a", strategy: "newest" }, "mix")).toBe("newest");
  expect(feedbackStrategy({ id: "a" }, "mix")).toBe("mix");
  expect(feedbackStrategy({ id: "a", strategy: "newest" }, "popular")).toBe("popular");
});

test("a blended list reports one recommendation_shown per component (RC-58)", () => {
  const items = recs(
    [
      { id: "a", strategy: "for_you" },
      { id: "b", strategy: "popular" },
      { id: "c", strategy: "for_you" },
    ],
    { strategy: "mix" },
  );
  const host = document.createElement("div");
  renderItems(host, items);
  const track = vi.fn();
  const sent = vi.fn();
  reportShownByComponent(
    host,
    items,
    { features: async () => ({}), recommend: vi.fn(), track },
    "home",
    sent,
  );
  expect(track).toHaveBeenCalledTimes(2);
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    expect.objectContaining({ recId: "r1", strategy: "for_you", itemIds: ["a", "c"] }),
    { surface: "embed" },
  );
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    expect.objectContaining({ recId: "r1", strategy: "popular", itemIds: ["b"] }),
    { surface: "embed" },
  );
  expect(sent).toHaveBeenCalledTimes(1);
  // any other list sends the one event
  const plain = recs([{ id: "a" }, { id: "b" }], { strategy: "newest" });
  const h2 = document.createElement("div");
  renderItems(h2, plain);
  const t2 = vi.fn();
  reportShownByComponent(h2, plain, { features: async () => ({}), recommend: vi.fn(), track: t2 });
  expect(t2).toHaveBeenCalledTimes(1);
  expect(t2).toHaveBeenCalledWith(
    "recommendation_shown",
    expect.objectContaining({ strategy: "newest", itemIds: ["a", "b"] }),
    { surface: "embed" },
  );
});

// an IntersectionObserver the test fires by hand: every observed element comes into view
function fakeObserver() {
  type Entry = { isIntersecting: boolean; target: Element };
  const live: Array<{ cb: (entries: Entry[]) => void; targets: Element[] }> = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      private me: { cb: (entries: Entry[]) => void; targets: Element[] };
      constructor(cb: (entries: Entry[]) => void) {
        this.me = { cb, targets: [] };
        live.push(this.me);
      }
      observe(t: Element) {
        this.me.targets.push(t);
      }
      disconnect() {}
    },
  );
  return () => {
    for (const o of [...live]) o.cb(o.targets.map((target) => ({ isIntersecting: true, target })));
  };
}

test("the next page is added when the end of the list scrolls into view (RC-50)", async () => {
  const fire = fakeObserver();
  const host = document.createElement("bv-recommended");
  document.body.append(host);
  const first = recs([{ id: "a" }, { id: "b" }]);
  renderItems(host, [...first]);
  const track = vi.fn();
  const pages: Recs[] = [
    recs([{ id: "c" }, { id: "d" }], { nextCursor: "n2" }),
    recs([{ id: "e" }], {}),
  ];
  const next = vi.fn(async () => pages.shift() as Recs);
  const onPage = vi.fn();
  const stop = startPaging(
    {
      el: host,
      sdk: { features: async () => ({}), recommend: vi.fn(), track },
      slot: "home",
      next,
      onPage,
    },
    "n1",
    [...first],
  );
  expect(host.querySelector("[data-bv-sentinel]")).not.toBeNull();
  fire();
  await tick();
  expect(next).toHaveBeenLastCalledWith("n1");
  expect([...host.querySelectorAll("li")].map((li) => li.getAttribute("data-bv-item"))).toEqual([
    "a",
    "b",
    "c",
    "d",
  ]);
  expect(
    [...host.querySelectorAll("li")].map((li) => (li as HTMLElement).dataset.position),
  ).toEqual(["0", "1", "2", "3"]);
  expect(host.querySelectorAll("ul")).toHaveLength(1);
  fire();
  await tick();
  expect(next).toHaveBeenLastCalledWith("n2");
  expect(host.querySelectorAll("li")).toHaveLength(5);
  // the last page has no cursor: the sentinel is gone and nothing more is asked for
  expect(host.querySelector("[data-bv-sentinel]")).toBeNull();
  fire();
  await tick();
  expect(next).toHaveBeenCalledTimes(2);
  expect(onPage).toHaveBeenCalledTimes(2);
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    expect.objectContaining({ recId: "r1", itemIds: ["c", "d"] }),
    { surface: "embed" },
  );
  stop();
});

test("a failed page stops the loader and leaves the list as it is", async () => {
  const fire = fakeObserver();
  const host = document.createElement("bv-recommended");
  document.body.append(host);
  renderItems(host, [{ id: "a" }]);
  const next = vi.fn(async () => {
    throw new Error("offline");
  });
  startPaging(
    { el: host, sdk: { features: async () => ({}), recommend: vi.fn() } as Sdk, next },
    "n1",
    [{ id: "a" }],
  );
  fire();
  await tick();
  expect(host.querySelectorAll("li")).toHaveLength(1);
  expect(host.querySelector("[data-bv-sentinel]")).toBeNull();
  fire();
  await tick();
  expect(next).toHaveBeenCalledTimes(1);
});

test("without a cursor, or without IntersectionObserver, the first page is the list", () => {
  const host = document.createElement("div");
  const next = vi.fn();
  const sdk = { features: async () => ({}), recommend: vi.fn() } as Sdk;
  startPaging({ el: host, sdk, next }, undefined, []);
  startPaging({ el: host, sdk, next }, "n1", []);
  expect(host.querySelector("[data-bv-sentinel]")).toBeNull();
  expect(next).not.toHaveBeenCalled();
});

test("bv-recommended pages a blended list and sends each click with its item's strategy", async () => {
  const fire = fakeObserver();
  const page1 = recs(
    [
      { id: "a", strategy: "for_you" },
      { id: "b", strategy: "newest" },
    ],
    {
      strategy: "mix",
      nextCursor: "n1",
    },
  );
  const page2 = recs([{ id: "c", strategy: "newest" }], { strategy: "mix" });
  const recommend = vi.fn(async (o: Record<string, unknown>) => (o.cursor ? page2 : page1));
  const track = vi.fn();
  const el = document.createElement("bv-recommended") as HTMLElement & { sdk: unknown };
  el.setAttribute("slot-id", "grid");
  el.setAttribute("limit", "2");
  el.setAttribute("paging", "");
  el.setAttribute("mix", "for_you:1,newest:1");
  el.sdk = { features: async () => ({}), recommend, track };
  document.body.append(el);
  await tick();
  expect(recommend).toHaveBeenCalledWith(
    expect.objectContaining({
      slot: "grid",
      paging: true,
      mix: [
        { strategy: "for_you", share: 1 },
        { strategy: "newest", share: 1 },
      ],
    }),
  );
  fire();
  await tick();
  // the cursor request carries only the page size (and the client mark)
  expect(recommend).toHaveBeenLastCalledWith({ cursor: "n1", limit: 2, client: "widgets" });
  expect(el.querySelectorAll("li")).toHaveLength(3);
  (el.querySelector('[data-bv-item="c"] a') as HTMLElement).click();
  expect(track).toHaveBeenCalledWith(
    "recommendation_clicked",
    expect.objectContaining({ itemId: "c", strategy: "newest", position: 2 }),
    { surface: "embed" },
  );
});
