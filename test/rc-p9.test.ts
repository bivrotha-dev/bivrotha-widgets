import { expect, test, vi } from "vitest";
import "../src/recommended";
import { displayOpts, dropBadge, formatDisplayPrice } from "../src/rc-p9-display";

const el = (attrs: Record<string, string>) => {
  const e = document.createElement("div");
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

test("display-currency, min-drop-percent and within-days become filters; bad values are left out", () => {
  expect(
    displayOpts(el({ "display-currency": "eur", "min-drop-percent": "10", "within-days": "60" })),
  ).toEqual({ filters: { displayCurrency: "EUR", minDropPercent: 10, withinDays: 60 } });
  expect(displayOpts(el({}))).toEqual({});
  expect(
    displayOpts(el({ "display-currency": "euro", "min-drop-percent": "101", "within-days": "0" })),
  ).toEqual({});
  expect(displayOpts(el({ "within-days": "1.5", "min-drop-percent": "" }))).toEqual({});
  expect(displayOpts(el({ "min-drop-percent": "0" }))).toEqual({ filters: { minDropPercent: 0 } });
});

test("the drop badge rounds the percent and hides a drop under one percent", () => {
  expect(dropBadge(30)).toBe("-30%");
  expect(dropBadge(29.6)).toBe("-30%");
  expect(dropBadge(0.2)).toBeUndefined();
  expect(dropBadge(undefined)).toBeUndefined();
});

test("a display price is formatted in its currency, and read as a number where the code is unknown", () => {
  expect(formatDisplayPrice(74.5, "USD")).toContain("74.50");
  expect(formatDisplayPrice(74.5, "")).toBe("74.5");
});

test("the widget sends the display filters, shows displayPrice and the -30% badge", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const recommend = vi.fn(async () =>
    Object.assign(
      [
        {
          id: "jacket",
          title: "Jacket",
          recId: "r1",
          displayPrice: 74.52,
          displayCurrency: "USD",
          dropPercent: 30,
        },
        { id: "watch", title: "Watch", recId: "r1", dropPercent: 0.2 },
      ],
      { recId: "r1", strategy: "price_dropped" },
    ),
  );
  const w = document.createElement("bv-recommended") as HTMLElement & { sdk: unknown };
  w.setAttribute("catalog", "shop");
  w.setAttribute("strategy", "price_dropped");
  w.setAttribute("display-currency", "USD");
  w.setAttribute("show-drop", "");
  w.sdk = { features: async () => ({}), recommend, track: vi.fn() };
  document.body.append(w);
  await new Promise((r) => setTimeout(r, 5));
  expect(recommend).toHaveBeenCalledWith(
    expect.objectContaining({ filters: { displayCurrency: "USD" } }),
  );
  const cards = w.querySelectorAll("[data-bv-item]");
  expect(cards[0]?.querySelector("[data-bv-display-price]")?.textContent).toContain("74.52");
  expect(cards[0]?.querySelector("[data-bv-drop]")?.textContent).toBe("-30%");
  expect(cards[1]?.querySelector("[data-bv-display-price]")).toBeNull();
  expect(cards[1]?.querySelector("[data-bv-drop]")).toBeNull();
});
