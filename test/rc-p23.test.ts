import { expect, test } from "vitest";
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
