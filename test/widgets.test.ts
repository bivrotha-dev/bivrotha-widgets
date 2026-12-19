import { beforeEach, expect, test, vi } from "vitest";
import "../src/hero";
import "../src/rail";
import "../src/recommended";
import { evaluate, parseRules } from "../src/rules";

const tick = () => new Promise((r) => setTimeout(r, 0));
type El = HTMLElement & { sdk: unknown };

test("parseRules/evaluate", () => {
  const rules = parseRules("interest.a > 0.7 => A;interest.b>=1 => B\nbad line");
  expect(rules).toHaveLength(2);
  expect(evaluate(rules, { "interest.a": 0.9 })).toBe("A");
  expect(evaluate(rules, { "interest.a": 0.7, "interest.b": 1 })).toBe("B");
  expect(evaluate(rules, { "interest.a": "x" })).toBeUndefined();
});

// Elements upgrade on insertion; the sdk is set before connect by building them detached.
function mount(html: string, sdk: unknown): El {
  const host = document.createElement("div");
  host.innerHTML = html;
  const el = host.firstElementChild as El;
  el.sdk = sdk;
  document.body.append(el);
  return el;
}

beforeEach(() => {
  document.body.innerHTML = "";
});

const heroHtml = `<bv-hero rules="interest.a > 0.7 => a"><template data-block="default"><p>def</p></template><template data-block="a"><p>A</p></template></bv-hero>`;

test("hero picks block", async () => {
  const el = mount(heroHtml, {
    features: async () => ({ "interest.a": 0.9 }),
    recommend: async () => [],
  });
  await tick();
  expect(el.textContent).toBe("A");
});

test("hero holdout gets default", async () => {
  const track = vi.fn();
  const el = mount(heroHtml, {
    features: async () => ({ "interest.a": 0.9, holdout: true }),
    recommend: async () => [],
    track,
  });
  await tick();
  expect(el.textContent).toBe("def");
  expect(track).toHaveBeenCalledWith("widget_view", {
    widget: "hero",
    block: "default",
    holdout: true,
  });
});

test("recommended renders safe links only", async () => {
  const el = mount(`<bv-recommended catalog="c"></bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => [
      { id: "1", title: "One", url: "/p/1" },
      { id: "2", title: "<b>Two</b>", url: "javascript:alert(1)" },
    ],
  });
  await tick();
  const a = el.querySelectorAll("a");
  expect(a).toHaveLength(2);
  expect(a[0]?.getAttribute("href")).toBe("/p/1");
  expect(a[1]?.hasAttribute("href")).toBe(false);
  expect(el.querySelector("b")).toBeNull();
});

test("rail leaves fallback when empty", async () => {
  const el = mount(`<bv-rail heading="Next">fallback</bv-rail>`, {
    features: async () => ({}),
    recommend: async () => [],
  });
  await tick();
  expect(el.textContent).toBe("fallback");
});

test("recommended reports shown and clicked with the recId (REC-14)", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const track = vi.fn();
  const rec = { recId: "r1", strategy: "similar", slot: "pdp" };
  const recommend = vi.fn(async () => [
    { id: "1", title: "One", url: "/p/1", ...rec },
    { id: "2", title: "Two", ...rec },
  ]);
  const el = mount(`<bv-recommended slot-id="pdp" item-id="sku-9"></bv-recommended>`, {
    features: async () => ({}),
    recommend,
    track,
  });
  await tick();
  expect(recommend).toHaveBeenCalledWith({ slot: "pdp", itemId: "sku-9", limit: 6 });
  expect(track).toHaveBeenCalledWith("recommendation_shown", { ...rec, itemIds: ["1", "2"] });
  el.querySelectorAll("a")[1]?.dispatchEvent(new Event("click"));
  expect(track).toHaveBeenCalledWith("recommendation_clicked", {
    ...rec,
    itemId: "2",
    position: 1,
  });
  expect(el.querySelectorAll("li")[1]?.dataset.position).toBe("1");
  vi.unstubAllGlobals();
});

// An IntersectionObserver the test drives: `show` reports the listed elements as half visible.
function fakeObserver() {
  const observed: Element[] = [];
  let callback: IntersectionObserverCallback = () => {};
  class Fake {
    constructor(cb: IntersectionObserverCallback) {
      callback = cb;
    }
    observe(e: Element) {
      observed.push(e);
    }
    disconnect() {}
  }
  vi.stubGlobal("IntersectionObserver", Fake);
  return {
    observed,
    show: (...at: number[]) =>
      callback(
        at.map((i) => ({ target: observed[i], isIntersecting: true }) as IntersectionObserverEntry),
        {} as IntersectionObserver,
      ),
  };
}

test("each item is observed; shown carries the ids in view, one update adds the rest (RC-82)", async () => {
  const io = fakeObserver();
  const track = vi.fn();
  const rec = { recId: "r1", strategy: "similar", slot: "home" };
  const items = Array.from({ length: 12 }, (_, i) => ({ id: `i${i}`, title: `T${i}`, ...rec }));
  mount(`<bv-rail slot-id="home" limit="12"></bv-rail>`, {
    features: async () => ({}),
    recommend: async () => items,
    track,
  });
  await tick();
  expect(io.observed).toHaveLength(12); // one per <li>, not one for the rail
  expect(track).not.toHaveBeenCalled(); // nothing in view yet
  io.show(0, 1, 2);
  expect(track).toHaveBeenCalledTimes(1);
  expect(track).toHaveBeenLastCalledWith("recommendation_shown", {
    ...rec,
    itemIds: items.map((i) => i.id),
    viewedItemIds: ["i0", "i1", "i2"],
  });
  io.show(5, 3, 4); // scrolled to the 6th item
  expect(track).toHaveBeenCalledTimes(1); // still the one event: no update before the page is left
  document.dispatchEvent(new Event("visibilitychange")); // visible: nothing to send
  expect(track).toHaveBeenCalledTimes(1);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  expect(track).toHaveBeenCalledTimes(2);
  expect(track).toHaveBeenLastCalledWith("recommendation_shown", {
    ...rec,
    viewedItemIds: ["i0", "i1", "i2", "i3", "i4", "i5"], // in list order, no itemIds
  });
  globalThis.dispatchEvent(new Event("pagehide")); // nothing new since: no third event
  expect(track).toHaveBeenCalledTimes(2);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("a click reports its position, and a rail with no observer reports no viewability", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const track = vi.fn();
  const rec = { recId: "r2", slot: "pdp" };
  const el = mount(`<bv-rail slot-id="pdp"></bv-rail>`, {
    features: async () => ({}),
    recommend: async () => [
      { id: "a", ...rec },
      { id: "b", ...rec },
      { id: "c", ...rec },
    ],
    track,
  });
  await tick();
  expect(track).toHaveBeenCalledWith("recommendation_shown", {
    ...rec,
    strategy: undefined,
    variant: undefined,
    itemIds: ["a", "b", "c"],
  });
  expect(JSON.stringify(track.mock.calls[0])).not.toContain("viewedItemIds");
  el.querySelectorAll("a")[2]?.dispatchEvent(new Event("click"));
  expect(track).toHaveBeenLastCalledWith(
    "recommendation_clicked",
    expect.objectContaining({ itemId: "c", position: 2, recId: "r2" }),
  );
  vi.unstubAllGlobals();
});
