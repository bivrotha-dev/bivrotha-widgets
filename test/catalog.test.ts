import { expect, test } from "vitest";
import { feedback, type Item, type Recs } from "../src/base";

const recs = (extra: Record<string, unknown>): Recs =>
  Object.assign([{ id: "a" } as Item], { recId: "r1" }, extra) as Recs;

test("feedback carries the catalog of the answer, which the events then count in (RC-28)", () => {
  expect(feedback(recs({ catalog: "shop" }), "home").catalog).toBe("shop");
  expect(feedback(recs({}), "home").catalog).toBeUndefined();
});
