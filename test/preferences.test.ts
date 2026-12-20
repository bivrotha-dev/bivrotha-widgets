import { beforeEach, expect, test, vi } from "vitest";
import { languageOf, portalOf, portalServes, textsOf } from "../src/preferences";

const tick = () => new Promise((r) => setTimeout(r, 0));
type El = HTMLElement & { sdk: unknown; refresh: () => Promise<unknown> };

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

test("labels, groups and orders the stated values from the definitions, in the visitor's language", async () => {
  const lang = vi.spyOn(navigator, "language", "get").mockReturnValue("de-DE");
  const get = vi.fn(async () => ({
    preferences: {
      fit: { value: "slim", source: "stated" },
      size: { value: ["M"], source: "stated" },
      price_bands: {
        value: [
          { category: "fashion/watches", min: 200, max: 1500, currency: "USD" },
          { category: "fashion/tops", min: 5, max: 40, currency: "USD" },
        ],
        source: "stated",
      },
      price_band: { value: { min: 1, max: 9, currency: "EUR" }, source: "stated" },
    },
    definitions: [
      { key: "fit", label: "Fit", labels: { de: "Passform" }, displayGroup: "Clothing", order: 2 },
      { key: "size", label: "Your sizes", displayGroup: "Clothing", order: 1 },
    ],
  }));
  const sdk = {
    features: async () => ({}),
    recommend: async () => [],
    preferences: { get, set: vi.fn(async () => ({})), clear: vi.fn(async () => ({})) },
  };
  const el = mount(sdk);
  await tick();
  await tick();
  lang.mockRestore();
  expect(get).toHaveBeenCalledWith({ definitions: true });
  const text = el.textContent ?? "";
  expect(text).toContain("Passform: slim");
  expect(text).toContain("Your sizes: M");
  expect(text).toContain("fashion/watches: 200 to 1500 USD; fashion/tops: 5 to 40 USD");
  expect(text).toContain("price band: 1 to 9 EUR");
  expect(text.indexOf("Clothing")).toBeLessThan(text.indexOf("Your sizes"));
  expect(text.indexOf("Your sizes")).toBeLessThan(text.indexOf("Passform"));
  // ungrouped keys come first
  expect(text.indexOf("price band:")).toBeLessThan(text.indexOf("Clothing"));
  expect(el.querySelector("button")?.textContent).toContain("Remove");
});

test("lists the wearers with their sizes and removes one through the SDK (PF-20)", async () => {
  const remove = vi.fn(async () => ({}));
  const set = vi.fn(async () => ({}));
  const wearers = [
    {
      id: "mia",
      label: "Mia",
      relation: "child",
      sizes: { "footwear.size_kids": ["3Y"], "apparel.top": ["3Y", "M"] },
    },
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

const plainSdk = (extra: Record<string, unknown> = {}) => ({
  features: async () => ({}),
  recommend: async () => [],
  preferences: { get: async () => ({ preferences: {} }), set: vi.fn(), clear: vi.fn() },
  ...extra,
});

test("consent section: the SDK's own state, and a button that opens the site's consent tool", async () => {
  const sdk = plainSdk({
    consent: () => ({ analytics: "granted", advertising: "denied", research: "unknown" }),
  });
  const el = mount(sdk);
  await tick();
  await tick();
  const sec = el.querySelector('section[part="consent"]') as HTMLElement;
  expect(sec.textContent).toContain("Your consent choices");
  expect(sec.textContent).toContain("Analytics: ✓");
  expect(sec.textContent).toContain("Advertising: ✗");
  expect(sec.textContent).not.toContain("Research");
  const seen: Event[] = [];
  el.addEventListener("bv-consent-open", (e) => {
    seen.push(e);
    e.preventDefault();
  });
  const opened = vi.fn();
  (el as unknown as { onConsentOpen: () => void }).onConsentOpen = opened;
  (sec.querySelector("button") as HTMLButtonElement).click();
  expect(seen).toHaveLength(1);
  expect(seen[0]?.cancelable).toBe(true);
  expect(opened).toHaveBeenCalledTimes(1);
});

test("consent='off' leaves the section out", async () => {
  const el = mount(plainSdk(), 'consent="off"');
  await tick();
  await tick();
  expect(el.querySelector('section[part="consent"]')).toBeNull();
  expect(el.textContent).toContain("What we know about you");
});

/** The hosted portal: the rights probe, the token's view and the consent write. */
function portalFetch(consent: unknown) {
  const calls: { method: string; url: string; body: unknown; auth: string | null }[] = [];
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({
      method: init?.method ?? "GET",
      url,
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      auth: new Headers(init?.headers).get("authorization"),
    });
    if (url.endsWith("/api/v1/rights/portal"))
      return new Response(JSON.stringify({ service: "bivrotha-rights" }));
    if (url.endsWith("/preferences/consent"))
      return new Response(JSON.stringify({ status: "applied" }));
    return new Response(JSON.stringify({ sites: [{ site: "s1", consent }] }));
  });
  vi.stubGlobal("fetch", f);
  return calls;
}

test("with a view token: one switch per purpose, written through the consent route", async () => {
  const calls = portalFetch({
    mode: "toggles",
    handoffUrl: null,
    purposes: [
      { purpose: "analytics", granted: true },
      { purpose: "advertising", granted: true },
    ],
  });
  const el = mount(plainSdk(), 'portal="https://portal.example" view-token="tok"');
  for (let n = 0; n < 4; n++) await tick();
  const boxes = [
    ...el.querySelectorAll('section[part="consent"] input[type=checkbox]'),
  ] as HTMLInputElement[];
  expect(boxes).toHaveLength(2);
  expect(boxes.map((b) => b.checked)).toEqual([true, true]);
  expect(el.querySelector('section[part="consent"]')?.textContent).toContain("Advertising");
  expect(calls.find((c) => c.url.endsWith("/api/v1/rights/preferences"))?.auth).toBe("Bearer tok");
  boxes[1]?.click();
  for (let n = 0; n < 4; n++) await tick();
  const put = calls.find((c) => c.method === "PUT");
  expect(put).toMatchObject({
    url: "https://portal.example/api/v1/rights/preferences/consent",
    auth: "Bearer tok",
    body: { site: "s1", purposes: { advertising: false } },
  });
  vi.unstubAllGlobals();
});

test("with a view token: an org that hands consent over gets the link and the event, one that hides it gets none", async () => {
  portalFetch({ mode: "handoff", handoffUrl: "https://shop.example/consent", purposes: [] });
  const a = mount(plainSdk(), 'portal="https://portal.example" view-token="tok"');
  for (let n = 0; n < 4; n++) await tick();
  const link = a.querySelector('section[part="consent"] a') as HTMLAnchorElement;
  expect(link.href).toBe("https://shop.example/consent");
  expect(a.querySelector('section[part="consent"] input')).toBeNull();
  let prevented = false;
  a.addEventListener("bv-consent-open", (e) => {
    expect((e as CustomEvent).detail).toEqual({ handoffUrl: "https://shop.example/consent" });
    e.preventDefault();
  });
  const click = new MouseEvent("click", { bubbles: true, cancelable: true });
  link.dispatchEvent(click);
  prevented = click.defaultPrevented;
  expect(prevented).toBe(true); // the site opened its own tool: the link does not navigate
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
  portalFetch({ mode: "hidden", handoffUrl: null, purposes: [] });
  const b = mount(plainSdk(), 'portal="https://portal.example" view-token="tok"');
  for (let n = 0; n < 4; n++) await tick();
  expect(b.querySelector('section[part="consent"]')).toBeNull();
  vi.unstubAllGlobals();
});

test("an unreachable portal falls back to the SDK's own state", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("no", { status: 500 })),
  );
  const el = mount(
    plainSdk({ consent: () => ({ analytics: "granted" }) }),
    'portal="https://portal.example" view-token="tok"',
  );
  for (let n = 0; n < 4; n++) await tick();
  expect(el.querySelector('section[part="consent"]')?.textContent).toContain("Analytics: ✓");
  vi.unstubAllGlobals();
});

test("renders in the language of the lang attribute, the page, or the org's own strings", async () => {
  const sdk = plainSdk({ consent: () => ({ advertising: "granted" }) });
  const fr = mount(sdk, 'lang="fr-CA"');
  await tick();
  await tick();
  expect(fr.textContent).toContain("Ce que nous savons de vous");
  expect(fr.textContent).toContain("Publicité: ✓");
  expect(fr.textContent).toContain("Gérer le consentement");
  expect(fr.textContent).toContain("Effacer ce que j'ai indiqué à ce site");
  expect((fr.firstElementChild as HTMLElement).getAttribute("lang")).toBe("fr-CA");
  document.body.innerHTML = "";
  document.documentElement.lang = "ja";
  const ja = mount(sdk);
  await tick();
  await tick();
  expect(ja.textContent).toContain("私たちが把握していること");
  document.documentElement.lang = "";
  document.body.innerHTML = "";
  const rewritten = mount(sdk, 'lang="fr"');
  (rewritten as unknown as { strings: unknown }).strings = { title: "Vos données chez nous" };
  await rewritten.refresh();
  await tick();
  expect(rewritten.textContent).toContain("Vos données chez nous");
  expect(rewritten.textContent).toContain("Gérer le consentement");
});

test("a language that is not built in uses the org's strings and English for the rest", async () => {
  const el = mount(plainSdk(), 'lang="ar"');
  (el as unknown as { strings: unknown }).strings = { ar: { title: "ما نعرفه عنك" } };
  await el.refresh();
  await tick();
  expect(el.textContent).toContain("ما نعرفه عنك");
  expect(el.textContent).toContain("Download a copy");
  expect((el.firstElementChild as HTMLElement).getAttribute("dir")).toBe("rtl");
});

test("text lookup: own wording, then the built-in language, then English", () => {
  expect(languageOf("pt-BR")).toBe("pt");
  expect(languageOf("DE")).toBe("de");
  expect(languageOf("tlh")).toBe("en");
  expect(languageOf(null)).toBe("en");
  const own = textsOf("fr-CA", { fr: { title: "Nos données" }, "fr-ca": { saved: "Sauvegardé." } });
  expect(own("title")).toBe("Nos données");
  expect(own("saved")).toBe("Sauvegardé.");
  expect(own("download")).toBe("Télécharger une copie");
  expect(textsOf("de", { title: "Flach" })("title")).toBe("Flach");
  expect(textsOf("tlh", undefined)("download")).toBe("Download a copy");
  expect(textsOf("sv", undefined)("remove", { item: "märke" })).toBe("Ta bort märke");
  expect(textsOf("en", undefined)("no_such_key")).toBe("no_such_key");
});
