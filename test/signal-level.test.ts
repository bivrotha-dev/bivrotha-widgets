import { expect, test, vi } from "vitest";
import type { Item, Recs, Sdk } from "../src/base";
import { answerLevel, levelSdk } from "../src/signal-level";

const item = (id: string, level?: string): Item => ({
  id,
  reason: level ? { text: "t", level } : { text: "t" },
});
const recs = (items: Item[], extra: Record<string, unknown> = {}): Recs =>
  Object.assign(items, { recId: "r1" }, extra) as Recs;

function sdkOf(answer: Recs) {
  const track = vi.fn();
  const sdk: Sdk = { features: async () => ({}), recommend: async () => answer, track };
  return { sdk: levelSdk(sdk), track };
}

test("the level of an answer is signalLevel, else the level of its first item (RC-60)", () => {
  expect(answerLevel(recs([item("a", "item")], { signalLevel: "product" }))).toBe("product");
  expect(answerLevel(recs([item("a", "cluster")]))).toBe("cluster");
  expect(answerLevel(recs([item("a")]))).toBeUndefined();
  expect(answerLevel(recs([item("a", "group")]))).toBe("group");
  expect(answerLevel(recs([item("a", "family")]))).toBeUndefined();
  expect(answerLevel(undefined)).toBeUndefined();
});

test("recommendation_shown carries the answer's level, a click the level of its item", async () => {
  const { sdk, track } = sdkOf(recs([item("B2", "product"), item("C1", "item")]));
  await sdk.recommend({});
  sdk.track?.("recommendation_shown", { recId: "r1", itemIds: ["B2", "C1"] });
  sdk.track?.("recommendation_clicked", { recId: "r1", itemId: "C1" }, { surface: "pdp" });
  expect(track).toHaveBeenNthCalledWith(
    1,
    "recommendation_shown",
    { recId: "r1", itemIds: ["B2", "C1"], level: "product" },
    undefined,
  );
  expect(track).toHaveBeenNthCalledWith(
    2,
    "recommendation_clicked",
    { recId: "r1", itemId: "C1", level: "item" },
    { surface: "pdp" },
  );
});

test("an answer without a level sends nothing extra, and a level already sent is kept", async () => {
  const { sdk, track } = sdkOf(recs([item("a")]));
  await sdk.recommend({});
  sdk.track?.("recommendation_shown", { recId: "r1" });
  sdk.track?.("recommendation_clicked", { recId: "r1", itemId: "a", level: "cluster" });
  sdk.track?.("page_viewed", { x: 1 });
  expect(track).toHaveBeenNthCalledWith(1, "recommendation_shown", { recId: "r1" }, undefined);
  expect(track).toHaveBeenNthCalledWith(
    2,
    "recommendation_clicked",
    { recId: "r1", itemId: "a", level: "cluster" },
    undefined,
  );
  expect(track).toHaveBeenNthCalledWith(3, "page_viewed", { x: 1 }, undefined);
});
