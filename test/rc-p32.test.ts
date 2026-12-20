import { beforeEach, expect, test, vi } from "vitest";
import "../src/rail";
import "../src/recommended";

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

const answer = () =>
  Object.assign(
    [
      { id: "a", title: "A", recId: "r1" },
      {
        id: "P1",
        title: "Paid",
        recId: "r1",
        sponsored: true,
        reason: { code: "sponsored", text: "Gesponsert" },
      },
      { id: "b", title: "B", recId: "r1" },
    ],
    { recId: "r1", slot: "home", strategy: "for_you" },
  );
const sdkWith = (track: unknown) => ({
  features: async () => ({}),
  recommend: async () => answer(),
  track,
});

test("sponsored items are labelled, reported as their own list and clicked as sponsored (RC-69)", async () => {
  const track = vi.fn();
  const el = mount(`<bv-recommended slot-id="home"></bv-recommended>`, sdkWith(track));
  await tick();
  const label = el.querySelector("[data-bv-item='P1'] [data-bv-sponsored]");
  expect(label?.textContent).toBe("Gesponsert"); // the translated reason text
  expect(el.querySelectorAll("[data-bv-sponsored]")).toHaveLength(1);
  expect(track).toHaveBeenCalledWith(
    "recommendation_shown",
    expect.objectContaining({ itemIds: ["a", "b"], sponsoredItemIds: ["P1"] }),
    expect.anything(),
  );
  el.querySelector<HTMLElement>("[data-bv-item='P1'] a")?.click();
  expect(track).toHaveBeenCalledWith(
    "recommendation_clicked",
    expect.objectContaining({ itemId: "P1", position: 1, sponsored: true }),
    expect.anything(),
  );
  el.querySelector<HTMLElement>("[data-bv-item='a'] a")?.click();
  const plain = track.mock.calls.find(
    (c) => c[0] === "recommendation_clicked" && c[1].itemId === "a",
  );
  expect(plain?.[1]).not.toHaveProperty("sponsored");
});

test("sponsored-label sets the text and an empty value never leaves the card unlabelled", async () => {
  const el = mount(
    `<bv-recommended slot-id="home" sponsored-label="Ad"></bv-recommended>`,
    sdkWith(vi.fn()),
  );
  await tick();
  expect(el.querySelector("[data-bv-sponsored]")?.textContent).toBe("Ad");
  const blank = mount(`<bv-rail slot-id="home" sponsored-label="  "></bv-rail>`, {
    ...sdkWith(vi.fn()),
    recommend: async () =>
      Object.assign([{ id: "P1", title: "Paid", sponsored: true }], { recId: "r" }),
  });
  await tick();
  expect(blank.querySelector("[data-bv-sponsored]")?.textContent).toBe("Sponsored");
});

test("a dismissible card has a Not interested button that removes it and reports the dismissal (RC-68)", async () => {
  const track = vi.fn();
  const el = mount(`<bv-recommended slot-id="home" dismissible></bv-recommended>`, sdkWith(track));
  await tick();
  const buttons = el.querySelectorAll<HTMLButtonElement>("button.bv-dismiss");
  expect(buttons).toHaveLength(3);
  expect(buttons[0]?.textContent).toBe("Not interested");
  expect(buttons[0]?.type).toBe("button");
  const onDismiss = vi.fn();
  el.addEventListener("bv:dismiss", onDismiss);
  buttons[0]?.click();
  expect(el.querySelector("[data-bv-item='a']")).toBeNull();
  expect(el.querySelectorAll("[data-bv-item]")).toHaveLength(2);
  expect(onDismiss).toHaveBeenCalledTimes(1);
  expect(track).toHaveBeenCalledWith(
    "recommendation_dismissed",
    {
      recId: "r1",
      itemId: "a",
      slot: "home",
      strategy: "for_you",
      variant: undefined,
      scope: "item",
    },
    expect.anything(),
  );
  // the dismiss button is not a click on the item
  expect(track.mock.calls.some((c) => c[0] === "recommendation_clicked")).toBe(false);
});

test("without the attribute there is no button, and an embed widget never shows one", async () => {
  const el = mount(`<bv-recommended slot-id="home"></bv-recommended>`, sdkWith(vi.fn()));
  await tick();
  expect(el.querySelector("button")).toBeNull();
  const off = mount(`<bv-rail slot-id="home" dismissible="false"></bv-rail>`, sdkWith(vi.fn()));
  await tick();
  expect(off.querySelector("button")).toBeNull();
});
