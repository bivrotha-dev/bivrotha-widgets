import { expect, test, vi } from "vitest";
import "../src/recommended";
import { exploredIds } from "../src/rc-p23-explored";

test("exploredIds lists the exploration items, in list order, never a sponsored one", () => {
  expect(
    exploredIds([
      { id: "a" },
      { id: "x", exploration: true },
      { id: "p", exploration: true, sponsored: true },
      { id: "b", exploration: false },
      { id: "y", exploration: true },
    ]),
  ).toEqual(["x", "y"]);
  expect(exploredIds([])).toEqual([]);
  expect(exploredIds([{ id: "a" }])).toEqual([]);
});

test("a shown event carries exploredItemIds (RC-55)", async () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const track = vi.fn();
  const el = document.createElement("bv-recommended") as HTMLElement & { sdk: unknown };
  el.setAttribute("slot-id", "home");
  el.sdk = {
    features: async () => ({}),
    recommend: async () =>
      Object.assign(
        [
          { id: "a", title: "A", recId: "r1" },
          { id: "x", title: "X", recId: "r1", exploration: true },
        ],
        { recId: "r1", slot: "home", strategy: "for_you" },
      ),
    track,
  };
  document.body.append(el);
  await new Promise((r) => setTimeout(r, 5));
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    expect.objectContaining({ itemIds: ["a", "x"], exploredItemIds: ["x"] }),
    expect.anything(),
  );
});
