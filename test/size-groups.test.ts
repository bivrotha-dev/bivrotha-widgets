import { describe, expect, it } from "vitest";
import { sizeLines } from "../src/size-groups";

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
