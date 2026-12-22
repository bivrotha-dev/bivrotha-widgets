import { beforeEach, expect, test, vi } from "vitest";
import { kindOf, parse, rows, sourceText } from "../src/aspect-view";
import "../src/preferences"; // registers <bv-preference-centre>, which the tests below mount

const defined = <T>(v: T | null | undefined): T => v as T;

const tick = () => new Promise((r) => setTimeout(r, 0));
type El = HTMLElement & { sdk: unknown };

beforeEach(() => {
  document.body.innerHTML = "";
});

const aspects = {
  "apparel.top_size_alpha": {
    value: "m",
    source: "observed",
    label: "Top size",
    domain: "apparel",
    type: "enum",
    values: ["s", "m", "l"],
  },
  "demographics.age_band": {
    value: "25_34",
    source: "derived",
    label: "Age band",
    domain: "demographics",
    from: ["demographics.birth_date"],
  },
  "demographics.birth_date": {
    value: null,
    source: "declared",
    unknown: true,
    label: "Birth date",
    domain: "demographics",
  },
};

function mount(sdk: unknown, attrs = ""): El {
  const host = document.createElement("div");
  host.innerHTML = `<bv-preference-centre consent="off" portal="off" ${attrs}></bv-preference-centre>`;
  const el = host.firstElementChild as El;
  el.sdk = sdk;
  document.body.append(el);
  return el;
}
const sdkWith = (over: Record<string, unknown> = {}, stated: Record<string, unknown> = {}) => {
  const set = vi.fn(async () => ({}));
  const clear = vi.fn(async () => ({}));
  const profile = vi.fn(async () => ({
    interests: [],
    aspects,
    affinities: {
      "footwear.size_us": {
        score: 0.6,
        via: ["apparel.top_size_alpha"],
        label: "Shoe size",
        domain: "footwear",
      },
    },
  }));
  return {
    set,
    clear,
    profile,
    sdk: {
      features: async () => ({}),
      recommend: async () => [],
      preferences: { get: async () => ({ preferences: stated }), set, clear },
      profile,
      ...over,
    },
  };
};

test("rows group by domain with a source tag; guesses and unknown ones have their own tags", () => {
  const r = rows(aspects, {
    "footwear.size_us": {
      score: 0.6,
      via: ["apparel.top_size_alpha"],
      label: "Shoe size",
      domain: "footwear",
    },
  });
  expect(r.map((x) => `${x.domain}/${x.label}/${x.source}`)).toEqual([
    "apparel/Top size/activity",
    "demographics/Age band/worked_out",
    "demographics/Birth date/unknown",
    "footwear/Shoe size/guess",
  ]);
  expect(sourceText(defined(r[1]))).toBe("Worked out from your other answers: Birth date");
  expect(sourceText(defined(r[3]))).toBe("Our guess: Top size");
  expect(defined(rows(aspects, null, new Set(["apparel.top_size_alpha"]))[0]).source).toBe(
    "corrected",
  );
});

test("the correction field is typed from the aspect and parsed before it is sent", () => {
  expect(kindOf({ type: "enum", values: ["a"] })).toBe("select");
  expect(kindOf({ type: "multi_enum", values: ["a"] })).toBe("multiselect");
  expect(kindOf({ type: "integer" })).toBe("number");
  expect(parse("number", "12")).toBe(12);
  expect(parse("number", "x")).toBeUndefined();
  expect(parse("boolean", "false")).toBe(false);
  expect(parse("multiselect", [])).toBeUndefined();
});

test("the widget asks for aspects and affinities and lists them under their domains", async () => {
  const { sdk, profile } = sdkWith();
  const el = mount(sdk);
  await tick();
  await tick();
  expect(profile).toHaveBeenCalledWith({ include: ["interests", "aspects", "affinities"] });
  const text = el.textContent ?? "";
  expect(text).toContain("What we know about you");
  expect(text).toContain("Apparel");
  expect(text).toContain("Top size: m (From your activity)");
  expect(text).toContain("Our guess: Top size");
  expect(text).toContain("You asked us not to use");
  expect(el.querySelector('[part="aspects"]')).not.toBeNull();
});

test("the downloaded copy asks for the same sections the block shows", async () => {
  (URL as unknown as { createObjectURL: unknown }).createObjectURL = () => "blob:x";
  (URL as unknown as { revokeObjectURL: unknown }).revokeObjectURL = () => {};
  const { sdk, profile } = sdkWith();
  const el = mount(sdk);
  await tick();
  await tick();
  profile.mockClear();
  const btn = [...el.querySelectorAll("button")].find((b) => b.textContent === "Download a copy");
  (btn as HTMLButtonElement).click();
  await tick();
  expect(profile).toHaveBeenCalledWith({ include: ["interests", "aspects", "affinities"] });
});

test("aspects=off leaves the block out and does not ask for the sections", async () => {
  const { sdk, profile } = sdkWith();
  const el = mount(sdk, 'aspects="off"');
  await tick();
  await tick();
  expect(profile).toHaveBeenCalledWith({ include: ["interests"] });
  expect(el.querySelector('[part="aspects"]')).toBeNull();
});

test("'Don't use this' writes null; undo on an unknown row removes the entry", async () => {
  const { sdk, set, clear } = sdkWith(
    {},
    { aspects: { value: { "demographics.birth_date": null }, source: "stated" } },
  );
  const el = mount(sdk);
  await tick();
  await tick();
  const row = [...el.querySelectorAll('[part="aspect"]')].find((x) =>
    x.textContent?.startsWith("Top size"),
  );
  (row?.querySelector("button") as HTMLButtonElement)?.click();
  const dialog = el.querySelector("dialog") as HTMLDialogElement;
  const radios = dialog.querySelectorAll("input[type=radio]");
  (radios[1] as HTMLInputElement).checked = true;
  defined(radios[1]).dispatchEvent(new Event("change"));
  defined(dialog.querySelector("form")).dispatchEvent(new Event("submit", { cancelable: true }));
  await tick();
  expect(set).toHaveBeenCalledWith({ aspects: { "apparel.top_size_alpha": null } });
  const undo = [...el.querySelectorAll("button")].find((b) => b.textContent === "Undo");
  undo?.click();
  await tick();
  expect(clear).toHaveBeenCalledWith({ aspect: "demographics.birth_date" });
});

test("'Correct it' on an enum aspect writes the chosen member", async () => {
  const { sdk, set } = sdkWith();
  const el = mount(sdk);
  await tick();
  await tick();
  const row = [...el.querySelectorAll('[part="aspect"]')].find((x) =>
    x.textContent?.startsWith("Top size"),
  );
  (row?.querySelector("button") as HTMLButtonElement)?.click();
  const dialog = el.querySelector("dialog") as HTMLDialogElement;
  const select = dialog.querySelector("select") as HTMLSelectElement;
  select.value = "l";
  select.dispatchEvent(new Event("change"));
  defined(dialog.querySelector("form")).dispatchEvent(new Event("submit", { cancelable: true }));
  await tick();
  // a value is stated under the aspect key itself (PF-71); only null and a refused key use the `aspects` map
  expect(set).toHaveBeenCalledWith({ "apparel.top_size_alpha": "l" });
});
