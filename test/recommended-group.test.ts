import { beforeEach, expect, test, vi } from "vitest";
import "../src/rail";
import "../src/recommended";
import "../src/recommended-group";

const tick = () => new Promise((r) => setTimeout(r, 5));
type El = HTMLElement & { sdk: unknown };

function mount(html: string, sdk: unknown): El {
  const host = document.createElement("div");
  host.innerHTML = html;
  const el = host.firstElementChild as El;
  el.sdk = sdk;
  document.body.append(el);
  return el;
}

beforeEach(() => {
  document.body.innerHTML = "";
  vi.stubGlobal("IntersectionObserver", undefined);
});

const rail = (ids: string[], recId: string) =>
  Object.assign(
    ids.map((id) => ({ id, title: id, recId })),
    { recId },
  );

test("a group asks once for all its rails and gives each its own answer (RC-48)", async () => {
  const recommendBatch = vi.fn(async () => ({
    personalized: false,
    results: [rail(["a", "b"], "r1"), rail(["c"], "r2")],
  }));
  const recommend = vi.fn(async () => []);
  const track = vi.fn();
  const el = mount(
    `<bv-recommended-group dedupe>
       <bv-recommended slot-id="hero" limit="2" min-items="1" fallbacks="popular" top-up></bv-recommended>
       <bv-rail slot-id="more"></bv-rail>
     </bv-recommended-group>`,
    { features: async () => ({}), recommend, recommendBatch, track },
  );
  // wait for the answer instead of a fixed pause: the batch is flushed from a timer a slow runner can delay
  await vi.waitFor(() => expect(el.querySelectorAll("bv-rail li")).toHaveLength(1));
  expect(recommend).not.toHaveBeenCalled();
  expect(recommendBatch).toHaveBeenCalledTimes(1);
  expect(recommendBatch).toHaveBeenCalledWith({
    requests: [
      {
        slot: "hero",
        limit: 2,
        surface: "embed",
        minItems: 1,
        fallbacks: ["popular"],
        topUp: true,
      },
      { slot: "more", limit: 8, surface: "embed" },
    ],
    dedupe: true,
    client: "widgets",
  });
  expect(el.querySelectorAll("bv-recommended li")).toHaveLength(2);
  expect(el.querySelectorAll("bv-rail li")).toHaveLength(1);
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    expect.objectContaining({ recId: "r2", itemIds: ["c"] }),
    { surface: "embed" },
  );
});

test("a rail that fails alone leaves its own content and the others render", async () => {
  const recommendBatch = vi.fn(async () => ({
    personalized: false,
    results: [{ error: "unknown_slot", message: "no such slot" }, rail(["c"], "r2")],
  }));
  const el = mount(
    `<bv-recommended-group>
       <bv-recommended slot-id="nope">server</bv-recommended>
       <bv-recommended slot-id="ok"></bv-recommended>
     </bv-recommended-group>`,
    { features: async () => ({}), recommend: async () => [], recommendBatch },
  );
  await tick();
  const [bad, good] = el.querySelectorAll("bv-recommended") as unknown as HTMLElement[];
  expect(bad?.dataset.state).toBe("error");
  expect(bad?.textContent).toBe("server");
  expect(good?.dataset.state).toBe("ready");
});

test("an SDK without recommendBatch is asked rail by rail, and dedupe drops a shown id", async () => {
  const recommend = vi
    .fn()
    .mockResolvedValueOnce(rail(["a", "b"], "r1"))
    .mockResolvedValueOnce(rail(["b", "c"], "r2"));
  const el = mount(
    `<bv-recommended-group dedupe>
       <bv-recommended slot-id="x"></bv-recommended><bv-recommended slot-id="y"></bv-recommended>
     </bv-recommended-group>`,
    { features: async () => ({}), recommend },
  );
  await tick();
  expect(recommend).toHaveBeenCalledTimes(2);
  const ids = [...el.querySelectorAll("[data-bv-item]")].map((n) => n.getAttribute("data-bv-item"));
  expect(ids).toEqual(["a", "b", "c"]);
});

test('min-items, fallbacks and top-up go into the body; fallbacks="" means none (RC-51)', async () => {
  const recommend = vi.fn(async () => []);
  mount(`<bv-recommended slot-id="s" min-items="3" fallbacks="" top-up="false"></bv-recommended>`, {
    features: async () => ({}),
    recommend,
  });
  await tick();
  expect(recommend).toHaveBeenCalledWith({
    slot: "s",
    limit: 6,
    surface: "embed",
    client: "widgets",
    minItems: 3,
    fallbacks: [],
    topUp: false,
  });
});

test("an empty answer (below min-items) renders nothing and reports nothing (RC-51)", async () => {
  const track = vi.fn();
  const empty = Object.assign([], { fallback: "below_min", available: 2 });
  const el = mount(`<bv-recommended slot-id="s" min-items="3">server</bv-recommended>`, {
    features: async () => ({}),
    recommend: async () => empty,
    track,
  });
  await tick();
  expect(el.dataset.state).toBe("empty");
  expect(el.textContent).toBe("server");
  expect(track).not.toHaveBeenCalled();
});
