import { beforeEach, expect, test, vi } from "vitest";
import "../src/hero";
import "../src/rail";
import "../src/recommended";
import { evaluate, parseRules } from "../src/rules";

const EMBED = { surface: "embed" };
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

test("recommended reserves the image size and swaps to the second image with hover-image", async () => {
  const items = [
    {
      id: "1",
      title: "One",
      url: "/p/1",
      image: "https://x.test/a.jpg",
      images: ["https://x.test/a.jpg", "https://x.test/b.jpg", "javascript:alert(1)"],
      imageWidth: 800,
      imageHeight: 600,
    },
  ];
  const sdk = { features: async () => ({}), recommend: async () => items };
  const el = mount(`<bv-recommended catalog="c" hover-image></bv-recommended>`, sdk);
  await tick();
  const img = el.querySelector("img") as HTMLImageElement;
  expect([img.width, img.height]).toEqual([800, 600]);
  const link = el.querySelector("a") as HTMLAnchorElement;
  link.dispatchEvent(new Event("mouseenter"));
  expect(img.src).toBe("https://x.test/b.jpg");
  link.dispatchEvent(new Event("mouseleave"));
  expect(img.src).toBe("https://x.test/a.jpg");
  document.body.innerHTML = "";
  const plain = mount(`<bv-recommended catalog="c"></bv-recommended>`, sdk);
  await tick();
  plain.querySelector("a")?.dispatchEvent(new Event("mouseenter"));
  expect((plain.querySelector("img") as HTMLImageElement).src).toBe("https://x.test/a.jpg");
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
  expect(recommend).toHaveBeenCalledWith({
    slot: "pdp",
    itemId: "sku-9",
    limit: 6,
    client: "widgets",
    surface: "embed",
  });
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    { ...rec, itemIds: ["1", "2"] },
    EMBED,
  );
  el.querySelectorAll("a")[1]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(track).toHaveBeenCalledWith(
    "recommendation_clicked",
    {
      ...rec,
      itemId: "2",
      position: 1,
    },
    EMBED,
  );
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
  expect(track).toHaveBeenLastCalledWith(
    "recommendation_shown",
    {
      ...rec,
      itemIds: items.map((i) => i.id),
      viewedItemIds: ["i0", "i1", "i2"],
    },
    EMBED,
  );
  io.show(5, 3, 4); // scrolled to the 6th item
  expect(track).toHaveBeenCalledTimes(1); // still the one event: no update before the page is left
  document.dispatchEvent(new Event("visibilitychange")); // visible: nothing to send
  expect(track).toHaveBeenCalledTimes(1);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
  document.dispatchEvent(new Event("visibilitychange"));
  expect(track).toHaveBeenCalledTimes(2);
  expect(track).toHaveBeenLastCalledWith(
    "recommendation_shown",
    {
      ...rec,
      viewedItemIds: ["i0", "i1", "i2", "i3", "i4", "i5"], // in list order, no itemIds
    },
    EMBED,
  );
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
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    {
      ...rec,
      strategy: undefined,
      variant: undefined,
      itemIds: ["a", "b", "c"],
    },
    EMBED,
  );
  expect(JSON.stringify(track.mock.calls[0])).not.toContain("viewedItemIds");
  el.querySelectorAll("a")[2]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(track).toHaveBeenLastCalledWith(
    "recommendation_clicked",
    expect.objectContaining({ itemId: "c", position: 2, recId: "r2" }),
    EMBED,
  );
  vi.unstubAllGlobals();
});

// ---- RC-90: card template, fields, DOM events, attribute changes ----

const rec = { recId: "r1", strategy: "similar", slot: "home", variant: "b" };
const cards = () => [
  {
    id: "1",
    title: "One",
    url: "/p/1",
    price: 10,
    reason: { code: "x", text: "Because you looked" },
    attributes: { condition: "used" },
    ...rec,
  },
  { id: "2", title: "<i>Two</i>", url: "javascript:alert(1)", price: 20, ...rec },
];
const cardHtml = `<template data-card><a href="{url}" onclick="x()"><span data-bv-field="title"></span><b data-bv-field="price"></b><em data-bv-field="attr_condition"></em><i data-bv-field="reason"></i><button data-bv-ignore>Save</button></a></template><p>fallback</p>`;

test("a template data-card renders each item and strips on* and javascript: URLs", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const el = mount(`<bv-recommended slot-id="home">${cardHtml}</bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => cards(),
  });
  await tick();
  const a = el.querySelectorAll("a");
  expect(a).toHaveLength(2);
  expect(a[0]?.getAttribute("href")).toBe("/p/1");
  expect(a[0]?.hasAttribute("onclick")).toBe(false);
  expect(a[0]?.getAttribute("data-bv-item")).toBe("1");
  expect(a[0]?.querySelector("b")?.textContent).toBe("10");
  expect(a[0]?.querySelector("em")?.textContent).toBe("used");
  expect(a[0]?.querySelector("i")?.textContent).toBe("Because you looked");
  expect(a[1]?.hasAttribute("href")).toBe(false);
  expect(a[1]?.querySelector("span")?.textContent).toBe("<i>Two</i>");
  expect(el.querySelector("p")).toBeNull();
  expect(el.dataset.state).toBe("ready");
  vi.unstubAllGlobals();
});

test("a click on a templated card reports recommendation_clicked, a data-bv-ignore click does not", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const track = vi.fn();
  const el = mount(`<bv-recommended slot-id="home">${cardHtml}</bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => cards(),
    track,
  });
  await tick();
  const clicks: unknown[] = [];
  el.addEventListener("bv:click", (e) => clicks.push((e as CustomEvent).detail.item.id));
  const span = el.querySelectorAll("a")[1]?.querySelector("span");
  span?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(track).toHaveBeenCalledWith(
    "recommendation_clicked",
    {
      recId: "r1",
      slot: "home",
      strategy: "similar",
      variant: "b",
      itemId: "2",
      position: 1,
    },
    EMBED,
  );
  track.mockClear();
  el.querySelector("button")?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(track).not.toHaveBeenCalledWith("recommendation_clicked", expect.anything());
  expect(clicks).toEqual(["2"]);
  vi.unstubAllGlobals();
});

test("a click carries the signal level of its own item, not of the first one (RC-60)", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const track = vi.fn();
  const items = cards().map((c, i) => ({
    ...c,
    reason: { code: "x", text: "t", level: i ? "cluster" : "product" },
  }));
  const el = mount(`<bv-recommended slot-id="home">${cardHtml}</bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => items,
    track,
  });
  await tick();
  const span = el.querySelectorAll("a")[1]?.querySelector("span");
  span?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(track).toHaveBeenCalledWith(
    "recommendation_clicked",
    expect.objectContaining({ itemId: "2", level: "cluster" }),
    EMBED,
  );
  vi.unstubAllGlobals();
});

test("bv:click is cancelable: preventDefault stops the navigation, the click is still reported", async () => {
  const track = vi.fn();
  const el = mount(`<bv-recommended slot-id="home"></bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => cards(),
    track,
  });
  await tick();
  el.addEventListener("bv:click", (e) => e.preventDefault());
  const click = new MouseEvent("click", { bubbles: true, cancelable: true });
  el.querySelector("a")?.dispatchEvent(click);
  expect(click.defaultPrevented).toBe(true);
  expect(track).toHaveBeenCalledWith(
    "recommendation_clicked",
    expect.objectContaining({ itemId: "1" }),
    EMBED,
  );
});

test("bv:rendered and bv:shown carry the response; data-state follows", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const events: [string, unknown][] = [];
  const recs = Object.assign(cards(), { ...rec, personalized: false });
  const host = document.createElement("div");
  host.innerHTML = `<bv-rail slot-id="home" heading="Next"></bv-rail>`;
  const el = host.firstElementChild as El;
  el.sdk = { features: async () => ({}), recommend: async () => recs, track: vi.fn() };
  for (const n of ["bv:rendered", "bv:shown"])
    el.addEventListener(n, (e) => events.push([n, (e as CustomEvent).detail]));
  document.body.append(el);
  expect(el.dataset.state).toBe("loading");
  await tick();
  expect(el.dataset.state).toBe("ready");
  expect(events.map((e) => e[0])).toEqual(["bv:rendered", "bv:shown"]);
  const detail = events[0]?.[1] as { items: unknown[]; personalized: boolean; recId: string };
  expect(detail.items).toHaveLength(2);
  expect(detail.personalized).toBe(false);
  expect(detail.recId).toBe("r1");
  expect(el.querySelector("h3")?.textContent).toBe("Next");
  expect(el.querySelector("ul")?.className).toBe("bv-list");
  expect(el.querySelector("li")?.className).toBe("bv-item");
  vi.unstubAllGlobals();
});

test("bv:empty fires and the fallback stays; bv:error fires and the fallback stays", async () => {
  const empty = mount(`<bv-recommended slot-id="a">fallback</bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => Object.assign([], { fallback: "no_consent" }),
  });
  const seen: string[] = [];
  empty.addEventListener("bv:empty", (e) => seen.push((e as CustomEvent).detail.fallback));
  await tick();
  expect(empty.dataset.state).toBe("empty");
  expect(empty.textContent).toBe("fallback");
  expect(seen).toEqual(["no_consent"]);

  const failing = mount(`<bv-recommended slot-id="a">fallback</bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => {
      throw new Error("network");
    },
  });
  const errs: unknown[] = [];
  failing.addEventListener("bv:error", (e) => errs.push((e as CustomEvent).detail.error));
  await tick();
  expect(failing.dataset.state).toBe("error");
  expect(failing.textContent).toBe("fallback");
  expect((errs[0] as Error).message).toBe("network");
});

test("an emptied refresh puts the server-rendered content back", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  let list: unknown[] = cards();
  const el = mount(`<bv-recommended slot-id="a">fallback</bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => list,
  });
  await tick();
  expect(el.querySelectorAll("li")).toHaveLength(2);
  list = [];
  await (el as unknown as { refresh(): Promise<void> }).refresh();
  expect(el.dataset.state).toBe("empty");
  expect(el.textContent).toBe("fallback");
  vi.unstubAllGlobals();
});

test("a changed attribute re-renders and the fields attribute reaches recommend()", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const recommend = vi.fn(async () => cards());
  const el = mount(`<bv-recommended slot-id="home" fields="price, brand"></bv-recommended>`, {
    features: async () => ({}),
    recommend,
    track: vi.fn(),
  });
  await tick();
  expect(recommend).toHaveBeenCalledTimes(1);
  expect(recommend).toHaveBeenLastCalledWith({
    slot: "home",
    limit: 6,
    fields: ["price", "brand"],
    client: "widgets",
    surface: "embed",
  });
  el.setAttribute("item-id", "sku-2");
  await tick();
  expect(recommend).toHaveBeenCalledTimes(2);
  expect(recommend).toHaveBeenLastCalledWith({
    slot: "home",
    itemId: "sku-2",
    limit: 6,
    fields: ["price", "brand"],
    client: "widgets",
    surface: "embed",
  });
  vi.unstubAllGlobals();
});

test("only the newest render is written when attributes change quickly", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const slow = new Promise<unknown[]>((r) =>
    setTimeout(() => r([{ id: "old", title: "Old" }]), 20),
  );
  let n = 0;
  const el = mount(`<bv-recommended slot-id="a"></bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => (n++ === 0 ? slow : [{ id: "new", title: "New" }]),
  });
  await tick();
  el.setAttribute("slot-id", "b");
  await new Promise((r) => setTimeout(r, 40));
  expect(el.textContent).toBe("New");
  vi.unstubAllGlobals();
});

// ---- MK-98: the locale attribute words the reason text ----
test("the locale attribute is sent and the reason text of the answer is the card's reason", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const recommend = vi.fn(async () => [
    {
      id: "j",
      recId: "r1",
      reason: { code: "viewed_together", text: "Les clients qui ont vu A ont aussi vu ceci." },
    },
  ]);
  const el = mount(
    `<bv-recommended slot-id="home" locale="fr"><template data-card><p data-bv-field="reason"></p></template></bv-recommended>`,
    { features: async () => ({}), recommend, track: vi.fn() },
  );
  await tick();
  expect(recommend).toHaveBeenCalledWith({
    slot: "home",
    locale: "fr",
    limit: 6,
    surface: "embed",
    client: "widgets",
  });
  expect(el.textContent).toContain("Les clients qui ont vu A ont aussi vu ceci.");
  vi.unstubAllGlobals();
});

// ---- RC-72: query and searchId ----
test("the query and search-id attributes are sent, and the shown and clicked events carry the searchId", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const track = vi.fn();
  const rec = { recId: "r9", slot: "search", searchId: "s-1" };
  const recommend = vi.fn(async () => [
    { id: "j", ...rec },
    { id: "k", ...rec },
  ]);
  const el = mount(
    `<bv-recommended slot-id="search" query="501 jeans" search-id="s-1"></bv-recommended>`,
    { features: async () => ({}), recommend, track },
  );
  await tick();
  expect(recommend).toHaveBeenCalledWith({
    slot: "search",
    client: "widgets", // RC-P38 names the caller
    query: "501 jeans",
    searchId: "s-1",
    limit: 6,
    surface: "embed",
  });
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    { ...rec, itemIds: ["j", "k"] },
    EMBED,
  );
  el.querySelectorAll("a")[0]?.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  expect(track).toHaveBeenLastCalledWith(
    "recommendation_clicked",
    {
      ...rec,
      itemId: "j",
      position: 0,
    },
    EMBED,
  );
  vi.unstubAllGlobals();
});

// RC-85: a slot bound to an experiment sends $exposure once per answer, for every arm; the arm
// that shows nothing renders nothing and sends no recommendation_shown.
test("$exposure is sent once per answer, also for the arm that shows nothing (RC-85)", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const exposure = { flagKey: "home-recs", exposed: true };
  const rec = { recId: "r1", strategy: "for_you", slot: "home", ...exposure };
  const withItems = Object.assign([{ id: "1", title: "One", ...rec }], {
    ...rec,
    variant: "treatment",
  });
  const track = vi.fn();
  mount(`<bv-recommended slot-id="home"></bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => withItems,
    track,
  });
  await tick();
  const exposures = track.mock.calls.filter(([n]) => n === "$exposure");
  expect(exposures).toEqual([["$exposure", { flag: "home-recs", variant: "treatment" }]]);
  expect(track.mock.calls.some(([n]) => n === "recommendation_shown")).toBe(true);

  document.body.innerHTML = "";
  const none = Object.assign([], {
    recId: "r2",
    strategy: "none",
    slot: "home",
    variant: "holdout",
    ...exposure,
  });
  const track2 = vi.fn();
  const el = mount(`<bv-rail heading="Next">fallback</bv-rail>`, {
    features: async () => ({}),
    recommend: async () => none,
    track: track2,
  });
  await tick();
  expect(track2.mock.calls).toEqual([["$exposure", { flag: "home-recs", variant: "holdout" }]]);
  expect(el.textContent).toBe("fallback"); // nothing rendered: the page keeps what it had
  vi.unstubAllGlobals();
});

test("no $exposure for a subject that was not assigned, or a slot without an experiment", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const track = vi.fn();
  const base = { recId: "r3", strategy: "for_you", slot: "home" };
  const items = [{ id: "1", title: "One", ...base }];
  mount(`<bv-recommended slot-id="home"></bv-recommended>`, {
    features: async () => ({}),
    recommend: async () =>
      Object.assign([...items], { ...base, flagKey: "f", variant: "a", exposed: false }),
    track,
  });
  mount(`<bv-recommended slot-id="plain"></bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => Object.assign([...items], base),
    track,
  });
  await tick();
  expect(track.mock.calls.some(([n]) => n === "$exposure")).toBe(false);
  vi.unstubAllGlobals();
});

// MK-83: a widget on a page of another site (embed mode): no SDK on the page, no storage, no id,
// drawn in a shadow root.
test("recommended in embed mode uses the token, sends no id and draws in a shadow root", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      const body = String(init.body);
      if (url.includes("/v1/recommend"))
        return new Response(
          JSON.stringify({
            recId: "r1",
            strategy: "similar",
            slot: "more-from-shop",
            items: [{ itemId: "a", title: "A", url: "/p/a" }],
          }),
        );
      expect(body).toContain("recommendation_");
      return new Response("{}", { status: 202 });
    }),
  );
  const host = document.createElement("div");
  host.innerHTML = `<bv-recommended embed-key="bvp_k" embed-token="e1.x.y" embed-endpoint="https://edge.example" slot-id="more-from-shop" strategy="similar" item-id="sku-1">fallback</bv-recommended>`;
  const el = host.firstElementChild as HTMLElement;
  document.body.append(el);
  await tick();
  await tick();
  expect(el.shadowRoot).not.toBeNull();
  expect(el.shadowRoot?.querySelectorAll("a")).toHaveLength(1);
  expect(el.querySelector("a")).toBeNull(); // nothing in the light tree
  expect(el.dataset.state).toBe("ready");
  const first = calls[0];
  expect(first?.url).toBe("https://edge.example/v1/recommend?k=bvp_k&e=e1.x.y");
  expect(first?.init.credentials).toBe("omit");
  expect(JSON.parse(String(first?.init.body))).toMatchObject({
    slot: "more-from-shop",
    strategy: "similar",
    itemId: "sku-1",
  });
  // recommendation_shown went out with no id; a click reports the item
  const shown = calls.find((c) => String(c.init.body).includes("recommendation_shown"));
  expect(shown).toBeDefined();
  expect(String(shown?.init.body)).not.toContain("subject");
  el.shadowRoot
    ?.querySelector("a")
    ?.dispatchEvent(new Event("click", { bubbles: true, composed: true }));
  await tick();
  const clicked = calls.find((c) => String(c.init.body).includes("recommendation_clicked"));
  expect(JSON.parse(String(clicked?.init.body)).attributes).toMatchObject({
    recId: "r1",
    itemId: "a",
    position: 0,
  });
  vi.unstubAllGlobals();
});

test("an embed widget keeps its light children when the answer is empty", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ items: [] }))),
  );
  const host = document.createElement("div");
  host.innerHTML = `<bv-recommended embed-key="k" embed-token="t" slot-id="s">fallback</bv-recommended>`;
  const el = host.firstElementChild as HTMLElement;
  document.body.append(el);
  await tick();
  await tick();
  expect(el.dataset.state).toBe("empty");
  expect(el.textContent).toBe("fallback");
  expect(el.shadowRoot?.querySelector("slot")).not.toBeNull();
  vi.unstubAllGlobals();
});
