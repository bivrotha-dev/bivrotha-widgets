import { beforeEach, expect, test, vi } from "vitest";
import { askable } from "../src/aspect-form";

const tick = () => new Promise((r) => setTimeout(r, 0));
type El = HTMLElement & { sdk: unknown };

const q = (key: string, input: string | null, over: Record<string, unknown> = {}) => ({
  key,
  question: `Q ${key}`,
  help: `help ${key}`,
  input,
  options: null,
  unit: null,
  min: null,
  max: null,
  step: null,
  declarable: true,
  consent: { explicit: null },
  ...over,
});
const items = [
  q("a.fit", "select", {
    options: [
      { value: "x", label: "X" },
      { value: "y", label: "Y" },
    ],
  }),
  q("a.tags", "multiselect", {
    options: [
      { value: "p", label: "P" },
      { value: "q", label: "Q" },
    ],
  }),
  q("a.age", "number", { min: 0, max: 120, step: 1, unit: "years" }),
  q("a.ok", "checkbox"),
  q("a.when", "date"),
  q("a.note", "text"),
  q("a.faith", "select", { consent: { explicit: "explicit:religion" }, options: [] }),
  q("a.compound", null, { declarable: false }),
];

beforeEach(() => {
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

function mount(sdk: unknown, attrs: string, fetched = items) {
  const f = vi.fn(
    async (_url?: unknown) => new Response(JSON.stringify({ locale: "en", items: fetched })),
  );
  vi.stubGlobal("fetch", f);
  const host = document.createElement("div");
  host.innerHTML = `<bv-aspect-form keys="a.fit,a.tags" ${attrs}></bv-aspect-form>`;
  const el = host.firstElementChild as El;
  el.sdk = sdk;
  document.body.append(el);
  return { el, f };
}

test("askable drops what cannot be asked and explicit-consent aspects the page did not name", () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  expect(askable(items as never, null).map((i) => i.key)).not.toContain("a.faith");
  expect(askable(items as never, null).map((i) => i.key)).not.toContain("a.compound");
  expect(askable(items as never, "religion").map((i) => i.key)).toContain("a.faith");
});

test("draws one labelled native control per aspect, prefilled, and saves only what changed", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const trait = vi.fn();
  const sdk = {
    features: async () => ({}),
    recommend: async () => [],
    profile: async () => ({ "a.fit": "x", "a.age": 30 }),
    trait,
  };
  const { el, f } = mount(sdk, 'locale="fr" api="https://app.example/"');
  await tick();
  await tick();
  expect(String(f.mock.calls[0]?.[0])).toBe(
    "https://app.example/api/v1/aspects/questions?keys=a.fit%2Ca.tags&locale=fr",
  );
  const labelled = (key: string) => {
    const input = el.querySelector(`[name="${key}"]`) as HTMLInputElement;
    return { input, label: el.querySelector(`label[for="${input.id}"]`) };
  };
  expect(labelled("a.fit").label?.textContent).toBe("Q a.fit");
  expect((labelled("a.fit").input as unknown as HTMLSelectElement).value).toBe("x");
  expect(labelled("a.age").input.type).toBe("number");
  expect(labelled("a.age").input.value).toBe("30");
  expect(labelled("a.ok").input.type).toBe("checkbox");
  expect(labelled("a.when").input.type).toBe("date");
  expect(el.querySelector("fieldset legend")?.textContent).toBe("Q a.tags");
  expect(el.querySelector('[name="a.faith"]')).toBeNull();
  expect(el.querySelector('[name="a.compound"]')).toBeNull();

  const form = el.querySelector("form") as HTMLFormElement;
  form.dispatchEvent(new Event("submit", { cancelable: true }));
  expect(trait).not.toHaveBeenCalled(); // nothing changed
  const saved = vi.fn();
  el.addEventListener("bv-aspect-form:saved", saved);
  labelled("a.age").input.value = "31";
  (el.querySelector('fieldset input[value="q"]') as HTMLInputElement).checked = true;
  form.dispatchEvent(new Event("submit", { cancelable: true }));
  expect(trait).toHaveBeenCalledWith({ "a.age": 31, "a.tags": ["q"] });
  expect(saved).toHaveBeenCalledTimes(1);
});

test("an explicit-consent aspect is drawn once the page names its category", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const { el } = mount(
    { features: async () => ({}), recommend: async () => [], trait: vi.fn() },
    'explicit-consent="religion"',
  );
  await tick();
  await tick();
  expect(el.querySelector('[name="a.faith"]')).not.toBeNull();
});

test("the widget source never uses innerHTML", async () => {
  const { readFileSync } = await import("node:fs");
  expect(readFileSync(new URL("../src/aspect-form.ts", import.meta.url), "utf8")).not.toMatch(
    /\.innerHTML\s*=/,
  );
});
