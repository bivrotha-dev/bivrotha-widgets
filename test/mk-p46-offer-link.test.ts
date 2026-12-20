import { expect, test } from "vitest";
import { itemHref } from "../src/mk-p46-offer-link";

test("a card links to the matched offer, else the item", () => {
  expect(itemHref({ url: "https://a.example/i1", offer: { url: "https://b.example/9" } })).toBe(
    "https://b.example/9",
  );
  expect(itemHref({ url: "https://a.example/i1" })).toBe("https://a.example/i1");
  expect(itemHref({ url: "/p/i1", offer: {} })).toBe("/p/i1");
});

test("an unsafe offer url is not used", () => {
  expect(itemHref({ url: "https://a.example/i1", offer: { url: "javascript:alert(1)" } })).toBe(
    "https://a.example/i1",
  );
  expect(itemHref({ offer: { url: "//evil.example" } })).toBeUndefined();
});
