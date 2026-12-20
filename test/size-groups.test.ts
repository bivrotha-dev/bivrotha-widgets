import { describe, expect, it } from "vitest";
import { showLines } from "../src/preference-present";
import { groupEntry, parseSizeText, sizeLines, sizeValue } from "../src/size-groups";

describe("sizeLines", () => {
  it("writes one line per group, with its scale", () => {
    expect(
      sizeLines({ footwear: ["uk:8"], "footwear.womens": ["eu:39", "eu:40"], tops: [] }),
    ).toEqual(["footwear: uk:8", "footwear (womens): eu:39, eu:40"]);
  });
  it("leaves a list to the presenter", () => {
    expect(sizeLines(["M", "L"])).toBeNull();
    expect(sizeLines(null)).toBeNull();
  });
});

describe("the keyed size preference (RC-64)", () => {
  it("reads a group that names its system once", () => {
    expect(
      sizeLines({ footwear: { system: "us", values: ["10.5", "11"] }, tops: ["M"], rings: {} }),
    ).toEqual(["footwear: US 10.5, 11", "tops: M"]);
    expect(groupEntry({ system: "eu", values: ["44.5", 3, " "] })).toEqual({
      system: "eu",
      values: ["44.5"],
    });
    expect(groupEntry({ system: "eu" })).toBeNull();
  });
  it("writes the value a picker saves: {system, values}, a list without a system, nothing for an empty group", () => {
    expect(
      sizeValue({
        footwear: { system: "us", values: ["10.5"] },
        tops: { values: [" M "] },
        bottoms: { values: [] },
      }),
    ).toEqual({ footwear: { system: "us", values: ["10.5"] }, tops: ["M"] });
    expect(sizeValue({ footwear: { system: "us", values: [""] } })).toBeNull();
    expect(parseSizeText("10.5, 11 ,,")).toEqual(["10.5", "11"]);
  });
  it("is what the preference presenter shows for the type size_map", () => {
    const def = { key: "size", type: "size_map" };
    expect(showLines(def, { footwear: { system: "us", values: ["10.5"] } }, "en")).toEqual([
      "footwear: US 10.5",
    ]);
    expect(showLines(def, ["M", "10.5"], "en")).toEqual(["M, 10.5"]);
  });
});
