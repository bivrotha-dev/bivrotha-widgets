import { expect, test, vi } from "vitest";
import type { Recs, Sdk } from "../src/base";
import { networkInterestsOff, networkInterestsSdk } from "../src/network-interests";

const el = (v?: string) => {
  const e = document.createElement("div");
  if (v !== undefined) e.setAttribute("network-interests", v);
  return e;
};
const sdkOf = () => {
  const recommend = vi.fn(async () => [] as unknown as Recs);
  return { sdk: { features: async () => ({}), recommend } as Sdk, recommend };
};

test("only network-interests=false switches the network off (RC-Q9)", () => {
  expect(networkInterestsOff(el("false"))).toBe(true);
  expect(networkInterestsOff(el(" False "))).toBe(true);
  expect(networkInterestsOff(el("true"))).toBe(false);
  expect(networkInterestsOff(el(""))).toBe(false);
  expect(networkInterestsOff(el())).toBe(false);
});

test("the request carries rules.networkInterests false and keeps its other rules", async () => {
  const { sdk, recommend } = sdkOf();
  await networkInterestsSdk(sdk, el("false")).recommend({
    slot: "home",
    rules: { pin: ["a"] },
  } as never);
  expect(recommend).toHaveBeenCalledWith({
    slot: "home",
    rules: { pin: ["a"], networkInterests: false },
  });
});

test("without the attribute the SDK is returned as it is", () => {
  const { sdk } = sdkOf();
  expect(networkInterestsSdk(sdk, el())).toBe(sdk);
  expect(networkInterestsSdk(sdk, el("true"))).toBe(sdk);
});
