import { expect, test } from "vitest";
import { arrange, definitionMap, labelOf, showLines } from "../src/preference-present";

const defs = definitionMap([
  { key: "fit", label: "Fit", labels: { de: "Passform" }, displayGroup: "Clothing", order: 2 },
  { key: "size", label: "Your sizes", displayGroup: "Clothing", order: 1 },
]);

test("the label is the translation, the label, then the key", () => {
  expect(labelOf(defs.fit, "fit", "de-AT")).toBe("Passform");
  expect(labelOf(defs.fit, "fit", "fr")).toBe("Fit");
  expect(labelOf(undefined, "paused_until", "en")).toBe("paused until");
  expect(labelOf(undefined, "hidden_owners", "de-AT")).toBe("Ausgeblendete Verkäufer");
  expect(labelOf(undefined, "followed_brands", "xx")).toBe("Followed brands");
});

test("ungrouped keys first, groups by name, then order and key", () => {
  expect(arrange(["fit", "size", "brand"], defs)).toEqual([
    { group: "", keys: ["brand"] },
    { group: "Clothing", keys: ["size", "fit"] },
  ]);
});

test("a band, a range, a band per category and an object per line", () => {
  expect(showLines(undefined, { min: 10, max: 50, currency: "EUR" }, "en")).toEqual([
    "10 to 50 EUR",
  ]);
  expect(showLines({ key: "w", type: "number_range" }, { min: 1, max: 2 }, "en")).toEqual([
    "1 to 2",
  ]);
  expect(
    showLines(undefined, [{ category: "tops", min: 5, max: 40, currency: "USD" }], "en"),
  ).toEqual(["tops: 5 to 40 USD"]);
  const def = {
    key: "m",
    type: "object_list",
    fields: [{ name: "part", labels: { de: "Teil" } }],
  };
  expect(showLines(def, [{ part: "chest", cm: 9 }], "de")).toEqual(["Teil: chest, cm: 9"]);
  expect(showLines(undefined, ["a", "b"], "en")).toEqual(["a, b"]);
});
