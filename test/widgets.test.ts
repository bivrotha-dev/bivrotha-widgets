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
  expect(track).toHaveBeenCalledWith("recommendation_clicked", { ...rec, itemId: "2" });
  vi.unstubAllGlobals();
});
