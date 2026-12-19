import { beforeEach, expect, test, vi } from "vitest";
import { portalOf, portalServes } from "../src/preferences";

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

test("has a second button that forgets what was inferred, the first keeps clearing stated", async () => {
  const clear = vi.fn(async () => ({}));
  const sdk = {
    features: async () => ({}),
    recommend: async () => [],
    preferences: { get: async () => ({ preferences: {} }), set: vi.fn(), clear },
  };
  const el = mount(sdk);
  await tick();
  const press = async (label: string) => {
    [...el.querySelectorAll("button")].find((b) => b.textContent === label)?.click();
    await tick();
  };
  await press("Clear what you told us");
  expect(clear).toHaveBeenLastCalledWith();
  await press("Forget what we inferred");
  expect(clear).toHaveBeenLastCalledWith({ source: "inferred,network" });
});

test("without the full SDK it keeps the fallback content", async () => {
  const el = mount({ features: async () => ({}), recommend: async () => [] });
  await tick();
  expect(el.dataset.state).toBe("error");
});

test("built-in rights request: type and email, then the emailed code, via the portal", async () => {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
    url.endsWith("/portal") && !init
      ? new Response(JSON.stringify({ service: "bivrotha-rights", api: 1 }))
      : url.endsWith("/portal")
        ? new Response(JSON.stringify({ id: "case-1" }), { status: 202 })
        : new Response(JSON.stringify({ ok: true })),
  );
  vi.stubGlobal("fetch", fetchMock);
  const sdk = {
    features: async () => ({}),
    recommend: async () => [],
    preferences: { get: async () => ({}), set: vi.fn(), clear: vi.fn() },
  };
  const el = mount(sdk, 'portal="https://portal.example/"');
  for (let n = 0; n < 4; n++) await tick();
  expect(el.dataset.portal).toBe("ready");
  const hosted = el.querySelector('a[part="link"]') as HTMLAnchorElement;
  expect(hosted.href).toBe("https://portal.example/preferences");
  const form = el.querySelector("form") as HTMLFormElement;
  (form.querySelector("select") as HTMLSelectElement).value = "delete";
  (form.querySelector("input[type=email]") as HTMLInputElement).value = "a@b.example";
  form.dispatchEvent(new Event("submit", { cancelable: true }));
  for (let n = 0; n < 4; n++) await tick();
  expect(fetchMock.mock.calls[1]?.[0]).toBe("https://portal.example/api/v1/rights/portal");
  expect(
    JSON.parse(String((fetchMock.mock.calls[1]?.[1] as RequestInit | undefined)?.body)),
  ).toEqual({
    type: "delete",
    email: "a@b.example",
  });
  (form.querySelector("input[name=token]") as HTMLInputElement).value = "123456";
  form.dispatchEvent(new Event("submit", { cancelable: true }));
  for (let n = 0; n < 4; n++) await tick();
  expect(fetchMock.mock.calls[2]?.[0]).toBe("https://portal.example/api/v1/rights/verify");
  expect(el.textContent).toContain("Verified");
  vi.unstubAllGlobals();
});

test("delete-url replaces the built-in form; portal=off hides it", async () => {
  const sdk = {
    features: async () => ({}),
    recommend: async () => [],
    preferences: { get: async () => ({}), set: vi.fn(), clear: vi.fn() },
  };
  const a = mount(sdk, 'delete-url="/privacy"');
  const b = mount(sdk, 'portal="off"');
  await tick();
  await tick();
  expect(a.querySelector("form")).toBeNull();
  expect(a.querySelector("a")?.getAttribute("href")).toBe("/privacy");
  expect(b.querySelector("form")).toBeNull();
});

test("rights portal: attribute, else the deployment's configured origin, else the default", () => {
  const sdk = (rightsPortal?: string) => ({
    features: async () => ({}),
    recommend: async () => [],
    config: () => (rightsPortal ? { rightsPortal } : {}),
  });
  expect(portalOf("https://own.example", sdk("https://cfg.example"))).toBe("https://own.example");
  expect(portalOf(null, sdk("https://cfg.example"))).toBe("https://cfg.example");
  expect(portalOf(null, sdk("http://insecure.example"))).toBe("https://bivrotha.com");
  expect(portalOf(null, sdk())).toBe("https://bivrotha.com");
});

test("a portal host that does not serve the rights API is never offered", async () => {
  const html = vi.fn(async () => new Response("<html>"));
  expect(await portalServes("https://not-rights.example", html as typeof fetch)).toBe(false);
  const down = vi.fn(async () => {
    throw new Error("offline");
  });
  expect(await portalServes("https://down.example", down as typeof fetch)).toBe(false);
  const ok = vi.fn(async () => new Response(JSON.stringify({ service: "bivrotha-rights" })));
  expect(await portalServes("https://ok.example/", ok as typeof fetch)).toBe(true);
  await portalServes("https://ok.example", ok as typeof fetch);
  expect(ok).toHaveBeenCalledTimes(1);
});

test("lists the wearers with their sizes and removes one through the SDK (PF-20)", async () => {
  const remove = vi.fn(async () => ({}));
  const set = vi.fn(async () => ({}));
  const wearers = [
    { id: "mia", label: "Mia", relation: "child", sizes: { "footwear.size_kids": ["3Y"], "apparel.top": ["3Y", "M"] } },
    { id: "rex", label: "Rex <b>", relation: "pet", stale: true },
  ];
  const sdk = {
    features: async () => ({}),
    recommend: async () => [],
    wearers: { remove },
    preferences: {
      get: async () => ({ preferences: { wearers: { value: wearers, source: "stated" } } }),
      set,
      clear: vi.fn(async () => ({})),
    },
  };
  const el = mount(sdk);
  await tick();
  await tick();
  expect(el.textContent).toContain("Mia (child): 3Y, M");
  expect(el.textContent).toContain("Rex <b> (pet) - may be out of date"); // text, never markup
  expect(el.textContent).not.toContain("wearers:"); // not dumped as JSON under "What you told us"
  expect(el.querySelector("[part=wearers] b")).toBeNull();
  const remover = [...el.querySelectorAll("button")].find((b) => b.textContent === "Remove Mia");
  remover?.click();
  await tick();
  expect(remove).toHaveBeenCalledWith("mia");
});

test("without sdk.wearers a removal rewrites the wearers preference", async () => {
  const set = vi.fn(async () => ({}));
  const sdk = {
    features: async () => ({}),
    recommend: async () => [],
    preferences: {
      get: async () => ({
        preferences: {
          wearers: {
            value: [
              { id: "mia", label: "Mia", relation: "child" },
              { id: "sam", label: "Sam", relation: "partner" },
            ],
            source: "stated",
          },
        },
      }),
      set,
      clear: vi.fn(async () => ({})),
    },
  };
  const el = mount(sdk);
  await tick();
  await tick();
  [...el.querySelectorAll("button")].find((b) => b.textContent === "Remove Mia")?.click();
  await tick();
  expect(set).toHaveBeenCalledWith({ wearers: [{ id: "sam", label: "Sam", relation: "partner" }] });
});
