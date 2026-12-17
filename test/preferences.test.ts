import { beforeEach, expect, test, vi } from "vitest";
import "../src/preferences";

const tick = () => new Promise((r) => setTimeout(r, 0));
type El = HTMLElement & { sdk: unknown };

beforeEach(() => {
  document.body.innerHTML = "";
});

function mount(sdk: unknown, attrs = ""): El {
  const host = document.createElement("div");
  host.innerHTML = `<bv-preference-centre ${attrs}></bv-preference-centre>`;
  const el = host.firstElementChild as El;
  el.sdk = sdk;
  document.body.append(el);
  return el;
}

test("lists stated values and inferred interests, and removes on click", async () => {
  const set = vi.fn(async () => ({}));
  const sdk = {
    features: async () => ({}),
    recommend: async () => [],
    preferences: {
      get: async () => ({ preferences: { brand: { value: ["nike"], source: "stated" } } }),
      set,
      clear: vi.fn(async () => ({})),
    },
    profile: async () => ({
      interests: [
        { node: "fashion/shoes", source: "first_party" },
        { node: "travel", source: "network" },
      ],
    }),
  };
  const el = mount(sdk, 'delete-url="javascript:alert(1)"');
  await tick();
  await tick();
  expect(el.textContent).toContain("brand: nike");
  expect(el.textContent).toContain("travel (from partner sites)");
  expect(el.querySelector("a")).toBeNull(); // unsafe delete-url is ignored
  (el.querySelector("button") as HTMLButtonElement).click();
  await tick();
  expect(set).toHaveBeenCalledWith({ brand: null });
  const notInterested = [...el.querySelectorAll("button")].find((b) =>
    b.textContent?.startsWith("Not interested in fashion"),
  );
  notInterested?.click();
  await tick();
  expect(set).toHaveBeenCalledWith({ not_interested: ["fashion/shoes"] });
});

test("without the full SDK it keeps the fallback content", async () => {
  const el = mount({ features: async () => ({}), recommend: async () => [] });
  await tick();
  expect(el.dataset.state).toBe("error");
});
