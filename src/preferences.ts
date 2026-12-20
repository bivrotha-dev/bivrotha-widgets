import { type AffinityEntry, type AspectEntry, aspectView } from "./aspect-view";
import { define, type Sdk, Widget } from "./base";
import { arrange, definitionMap, labelOf, showLines, sizeDomains } from "./preference-present";
import catalogue from "./preference-strings.json";
import { sizePicker } from "./size-picker";
import { type WearersApi, wearerRows, wearersSection } from "./wearers";

/**
 * <bv-preference-centre heading="What we know about you">
 *
 * The visitor's own view (PREF-4): what they told us (edit or remove each value), what we inferred
 * (interests, each with "not interested"), "clear what you told us", "forget what we inferred"
 * (inferred and network values), "download a copy" (this site's
 * profile and preferences as JSON), and a built-in access / deletion / opt-out request through the
 * hosted rights portal (`portal` attribute, else the deployment's `rightsPortal` from the SDK
 * remote config, else https://bivrotha.com), confirmed by an emailed
 * code and covering every site of the network, plus a link to the portal's hosted preference
 * centre (`<portal>/preferences`: what every network site knows, editable per site).
 * `delete-url` replaces that form with a link to the site's own request page; `portal="off"`
 * hides it. The portal link and form appear only once the host answers the rights probe
 * (`data-portal="ready"`; `"unavailable"` when it does not). Themeable with CSS custom
 * properties (--bv-pc-gap, --bv-pc-border, --bv-pc-accent)
 * and `part` names (heading, list, item, button, link, messages, topic, channel, pause, wearers).
 * "People you shop for" (PF-20): one row per wearer with its sizes and a remove button.
 * "Your sizes" (RC-64): when the org's `size` preference is the keyed type (size_map), one picker per
 * size group (footwear, tops, bottoms, dresses, outerwear) with a system selector and a field for the
 * sizes, saved as `{"footwear": {"system": "us", "values": ["10.5"]}}`; `size-picker="off"` hides it.
 * Extra `part` names: sizes, size-group, size-label, size-system, size-values.
 *
 * "What we know about you" (PF-122): every aspect value held about the visitor, grouped by domain,
 * one row each with a source tag (`You told us`, `From your activity`, `Worked out from your other
 * answers`, `Our guess`) and a "This is wrong" button opening a native dialog with two choices:
 * "Correct it" (writes `preferences.aspects[key]`; a stated value no later event overrides) and "Don't
 * use this" (null: do not hold or infer it). Corrected rows say "You corrected this" and unknown ones
 * are listed under "You asked us not to use"; both have an undo (DELETE ?aspect=key). `aspects="off"`
 * hides the block; at most 200 rows show before "Show all". Extra `part` names: aspects, domain,
 * aspect, source, dialog.
 *
 * "Messages" (MK-89): when the org declared topics, one row per topic and one checkbox per channel
 * (a required topic is locked on), a "Pause all until" date control and a "Resume" button; every
 * change is written with the visitor's token through `preferences.setTopic` / `pause` / `resume`.
 * Keys are labelled in the visitor's language (`navigator.language`), grouped under their display
 * group and ordered from the org's preference definitions (PF-79); a price band reads `min to max
 * CUR`, a band per category and an object list one line per entry. Without definitions the key
 * with underscores as spaces is the label.
 * DOM APIs only (no innerHTML): every value is text.
 *
 * Language (CS-50): `lang` (default the page's `<html lang>`) picks one of en, es, fr, de, it, pt, nl,
 * pl, sv, ja (`fr-CA` reads as `fr`; anything else is English). The `strings` property rewords or
 * translates any text: `{ title: "..." }` for the language in use, or `{ fr: { title: "..." } }` per
 * language (including languages that are not built in). Purpose names come from the same table;
 * `purposeLabels` (`{ fr: { advertising: { name, description } } }`) replaces them.
 *
 * Consent (CS-50): a "Your consent choices" section, on unless `consent="off"`. It shows what the SDK
 * knows of the visitor's consent and a "Manage consent" button that fires the cancelable DOM event
 * `bv-consent-open` (and calls the `onConsentOpen` property) so the site opens its own consent tool.
 * With `view-token` (a token from POST /api/v1/rights/view-token, which the page takes from its URL
 * fragment) the section reads the site's answers from the portal and, when the org lets people
 * switch purposes there, shows one switch per purpose that writes through
 * PUT /api/v1/rights/preferences/consent; an org that hands consent to its own tool gets the
 * button instead, and one that hides it gets no section.
 */
// The public site host serves the rights portal (/rights, /preferences, /api/v1/rights/*); the
// same app also answers on app.bivrotha.com, the management API host.
const DEFAULT_PORTAL = "https://bivrotha.com";

/** Rights host: the `portal` attribute, else the deployment's configured origin, else the default. */
export function portalOf(attr: string | null, sdk: Sdk): string {
  if (attr) return attr;
  let cfg: string | undefined;
  try {
    cfg = sdk.config?.().rightsPortal;
  } catch {
    // config() before init: fall back to the default host
  }
  return cfg && /^https:\/\//.test(cfg) ? cfg : DEFAULT_PORTAL;
}

const probes = new Map<string, Promise<boolean>>();

/**
 * True when `portal` serves the rights API (GET /api/v1/rights/portal answers with the
 * "bivrotha-rights" marker). Checked once per page per host, so a deployment whose rightsPortal
 * (or the built-in default) does not serve it never shows a form that cannot work.
 */
export function portalServes(portal: string, f: typeof fetch = fetch): Promise<boolean> {
  const base = portal.replace(/\/$/, "");
  let p = probes.get(base);
  if (!p) {
    p = f(`${base}/api/v1/rights/portal`)
      .then(async (r) => r.ok && ((await r.json()) as { service?: string }).service === RIGHTS)
      .catch(() => false);
    probes.set(base, p);
  }
  return p;
}
const RIGHTS = "bivrotha-rights";

/**
 * Access / delete / opt-out request (step 1: type and email; step 2: the emailed code), posted to
 * the hosted rights portal's public API. Same flow as the portal page.
 */
export function rightsForm(
  portal: string,
  el: (tag: string, text?: string, part?: string) => HTMLElement,
): HTMLElement {
  const base = portal.replace(/\/$/, "");
  const post = (path: string, body: unknown) =>
    fetch(`${base}/api/v1/rights/${path}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  const form = el("form", undefined, "rights") as HTMLFormElement;
  form.append(el("h4", "Your privacy rights"));
  const field = (label: string, input: HTMLElement) => {
    const l = el("label", `${label} `);
    l.append(input);
    return l;
  };
  const type = el("select") as HTMLSelectElement;
  type.name = "type";
  for (const [v, t] of [
    ["access", "Access my data"],
    ["delete", "Delete my data"],
    ["opt_out", "Opt out of sharing"],
  ] as const) {
    const o = el("option", t) as HTMLOptionElement;
    o.value = v;
    type.append(o);
  }
  const email = el("input") as HTMLInputElement;
  email.type = "email";
  email.name = "email";
  email.required = true;
  const code = el("input") as HTMLInputElement;
  code.name = "token";
  code.required = true;
  const status = el("p", undefined, "status");
  status.setAttribute("role", "status");
  const submit = el("button", "Send request", "button") as HTMLButtonElement;
  submit.type = "submit";
  const step1 = [field("Request", type), field("Email", email)];
  form.append(...step1, submit, status);
  let caseId: string | undefined;
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      if (!caseId) {
        const r = await post("portal", { type: type.value, email: email.value });
        if (!r.ok) throw new Error(String(r.status));
        caseId = ((await r.json()) as { id: string }).id;
        for (const f of step1) f.remove();
        form.insertBefore(field("Code from the email", code), submit);
        submit.textContent = "Verify";
        status.textContent = "Check your email for a verification code.";
      } else {
        const r = await post("verify", { id: caseId, token: code.value });
        status.textContent = r.ok
          ? "Verified. Your request is being processed."
          : "That code is not valid.";
        if (r.ok) submit.remove();
      }
    } catch {
      status.textContent = "Could not send your request. Try again later.";
    } finally {
      submit.disabled = false;
    }
  });
  return form;
}

/** The topic API of the full SDK's `preferences` (MK-89); older SDKs lack it and the section is skipped. */
interface TopicPrefs {
  topics?(): Promise<{ topics: Topic[]; channels: string[] }>;
  setTopic?(topic: string, channel: string, on: boolean | null): Promise<unknown>;
  pause?(until: Date | string): Promise<unknown>;
  resume?(): Promise<unknown>;
}
interface Topic {
  key: string;
  label: string;
  description?: string;
  defaults: Record<string, boolean>;
  required: boolean;
}

/** The value in force for one cell: required topics are always on, else stated, else the default. */
export function topicCell(
  t: Topic,
  channel: string,
  stated: Record<string, Record<string, boolean>> | undefined,
): boolean {
  if (t.required) return true;
  return stated?.[t.key]?.[channel] ?? t.defaults[channel] ?? true;
}

/** A pause that is still in force (RFC 3339 instant in the future), else null. */
export function activePause(v: unknown, now = Date.now()): string | null {
  if (typeof v !== "string") return null;
  const t = Date.parse(v);
  return Number.isFinite(t) && t > now ? v : null;
}

/** The "Messages" section: topic rows, channel checkboxes, pause and resume. */
function messagesSection(
  tp: TopicPrefs,
  reg: { topics: Topic[]; channels: string[] },
  stated: Record<string, { value: unknown; source: string }>,
  el: (tag: string, text?: string, part?: string) => HTMLElement,
  button: (label: string, onClick: () => Promise<unknown>) => HTMLElement,
  refresh: () => Promise<unknown>,
): HTMLElement {
  const sec = el("section", undefined, "messages");
  sec.append(el("h4", "Messages"));
  const matrix = stated.topics?.value as Record<string, Record<string, boolean>> | undefined;
  const channels = reg.channels.length ? reg.channels : ["email"];
  const table = el("table", undefined, "list");
  const head = el("tr");
  head.append(el("th", "Topic"));
  for (const c of channels) head.append(el("th", c.replaceAll("_", " ")));
  table.append(head);
  for (const t of reg.topics) {
    const row = el("tr", undefined, "topic");
    row.append(el("th", t.required ? `${t.label} (always sent)` : t.label));
    for (const c of channels) {
      const cell = el("td", undefined, "channel");
      const box = el("input") as HTMLInputElement;
      box.type = "checkbox";
      box.checked = topicCell(t, c, matrix);
      box.disabled = t.required;
      box.setAttribute("aria-label", `${t.label} by ${c.replaceAll("_", " ")}`);
      box.addEventListener("change", async () => {
        box.disabled = true;
        try {
          await tp.setTopic?.(t.key, c, box.checked);
        } catch {
          box.checked = !box.checked;
        }
        box.disabled = t.required;
      });
      cell.append(box);
      row.append(cell);
    }
    table.append(row);
  }
  sec.append(table);
  if (tp.pause) {
    const paused = activePause(stated.paused_until?.value);
    const form = el("form", undefined, "pause") as HTMLFormElement;
    const label = el("label", "Pause all until ");
    const date = el("input") as HTMLInputElement;
    date.type = "date";
    date.name = "until";
    label.append(date);
    const go = el("button", "Pause", "button") as HTMLButtonElement;
    go.type = "submit";
    form.append(label, go);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!date.value) return;
      try {
        await tp.pause?.(new Date(`${date.value}T23:59:59`));
        await refresh();
      } catch {
        go.disabled = false;
      }
    });
    sec.append(form);
    if (paused) {
      const note = el("p", `Paused until ${new Date(paused).toLocaleDateString()}.`);
      note.setAttribute("role", "status");
      sec.append(note);
      if (tp.resume) sec.append(button("Resume", () => tp.resume?.() ?? Promise.resolve()));
    }
  }
  return sec;
}

type Texts = Record<string, string>;
const BUILTIN = catalogue as Record<string, Texts>;
/** `strings` as the page gives it: one table for the language in use, or one per language. */
export type Overrides = Texts | Record<string, Texts>;
export type PurposeLabels = Record<string, Record<string, { name: string; description?: string }>>;

const lower = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k.toLowerCase(), v]));

/** The built-in language for a tag: `fr-CA` is `fr`; unknown or missing is `en`. */
export function languageOf(tag: string | null | undefined): string {
  const t = (tag ?? "").toLowerCase();
  const own = lower(BUILTIN);
  return t in own ? t : (t.split("-")[0] as string) in own ? (t.split("-")[0] as string) : "en";
}

/**
 * The text function of a language: the page's own wording first (`overrides`: a flat table, or one
 * per language), then the built-in table, then English. `{item}` is filled from `vars`.
 */
export function textsOf(
  lang: string,
  overrides: Overrides | undefined,
): (key: string, vars?: Record<string, string>) => string {
  const o = (overrides ?? {}) as Record<string, string | Texts>;
  const nested = Object.values(o).some((v) => typeof v === "object");
  const per = nested ? (lower(o) as Record<string, Texts>) : {};
  const mine: Texts = nested
    ? { ...per[lang.toLowerCase().split("-")[0] ?? ""], ...per[lang.toLowerCase()] }
    : (o as Texts);
  return (key, vars = {}) =>
    (mine[key] ?? BUILTIN[languageOf(lang)]?.[key] ?? BUILTIN.en?.[key] ?? key).replace(
      /\{(\w+)\}/g,
      (m, k: string) => vars[k] ?? m,
    );
}

interface ConsentBlock {
  mode: "toggles" | "handoff" | "hidden";
  purposes: { purpose: string; granted: boolean }[];
  handoffUrl: string | null;
}
/** The purposes the section lists when only the SDK's own consent state is known. */
const PURPOSES = [
  "personalization",
  "analytics",
  "advertising",
  "recommendations",
  "measurement",
  "research",
  "clean_room",
];

export class BvPreferenceCentre extends Widget {
  static observedAttributes = ["lang", "consent", "view-token", "aspects"];
  /** Rewording or translation of any text (see the class comment). */
  strings?: Overrides;
  /** Per-language purpose names and descriptions. */
  purposeLabels?: PurposeLabels;
  /** Called when the visitor asks to manage consent; the `bv-consent-open` event is fired too. */
  onConsentOpen?: () => void;

  /** What the portal holds of this visitor's consent for the site the token is for; null when unreachable. */
  private async portalConsent(
    portal: string,
    token: string,
  ): Promise<{ site: string; consent: ConsentBlock } | null> {
    try {
      const r = await fetch(`${portal.replace(/\/$/, "")}/api/v1/rights/preferences`, {
        headers: { authorization: `Bearer ${token}` },
      });
      if (!r.ok) return null;
      const v = (await r.json()) as { sites?: { site: string; consent?: ConsentBlock | null }[] };
      const s = v.sites?.[0];
      return s?.consent ? { site: s.site, consent: s.consent } : null;
    } catch {
      return null;
    }
  }

  /** The consent section (CS-50); null when the org hides it. */
  private async consentSection(
    sdk: Sdk,
    t: (key: string, vars?: Record<string, string>) => string,
    lang: string,
    el: (tag: string, text?: string, part?: string) => HTMLElement,
    refresh: () => Promise<unknown>,
  ): Promise<HTMLElement | null> {
    const token = this.getAttribute("view-token");
    const portal = portalOf(this.getAttribute("portal"), sdk);
    const remote =
      token && /^https:\/\//.test(portal) ? await this.portalConsent(portal, token) : null;
    let block: ConsentBlock;
    if (remote) block = remote.consent;
    else {
      // only the visitor's own consent state is known: show it and let the site's tool change it
      const state = sdk.consent?.() ?? {};
      block = {
        mode: "handoff",
        handoffUrl: null,
        purposes: PURPOSES.filter((p) => state[p] === "granted" || state[p] === "denied").map(
          (purpose) => ({ purpose, granted: state[purpose] === "granted" }),
        ),
      };
    }
    if (block.mode === "hidden") return null;
    const labels = lower((this.purposeLabels ?? {}) as Record<string, unknown>) as PurposeLabels;
    const label = (purpose: string) =>
      (labels[lang.toLowerCase()] ?? labels[lang.toLowerCase().split("-")[0] ?? ""])?.[purpose] ?? {
        name: t(`purpose_${purpose}`),
      };
    const sec = el("section", undefined, "consent");
    sec.append(el("h4", t("consent_heading")));
    if (block.mode === "toggles" && remote && token) {
      const list = el("ul", undefined, "list");
      for (const c of block.purposes) {
        const li = el("li", undefined, "item");
        const row = el("label");
        const box = el("input") as HTMLInputElement;
        box.type = "checkbox";
        box.checked = c.granted;
        box.addEventListener("change", async () => {
          box.disabled = true;
          try {
            const r = await fetch(
              `${portal.replace(/\/$/, "")}/api/v1/rights/preferences/consent`,
              {
                method: "PUT",
                headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
                body: JSON.stringify({ site: remote.site, purposes: { [c.purpose]: box.checked } }),
              },
            );
            if (!r.ok) throw new Error(String(r.status));
            this.dataset.consent = "saved";
            await refresh();
          } catch {
            box.checked = !box.checked;
            this.dataset.state = "error";
            box.disabled = false;
          }
        });
        row.append(box, ` ${label(c.purpose).name}`);
        li.append(row);
        const d = label(c.purpose).description;
        if (d) li.append(el("p", d));
        list.append(li);
      }
      sec.append(list);
      return sec;
    }
    if (block.mode === "handoff" && block.purposes.length) {
      const list = el("ul", undefined, "list");
      for (const c of block.purposes) {
        const state = c.granted ? "✓" : "✗";
        list.append(el("li", `${label(c.purpose).name}: ${state}`, "item"));
      }
      sec.append(list);
    }
    const open = (e?: Event) => {
      const ev = this.emit("bv-consent-open", { handoffUrl: block.handoffUrl }, true);
      this.onConsentOpen?.();
      if (ev.defaultPrevented || this.onConsentOpen) e?.preventDefault();
    };
    if (block.handoffUrl && /^https:\/\//.test(block.handoffUrl)) {
      const a = el("a", t("consent_manage"), "link") as HTMLAnchorElement;
      a.href = block.handoffUrl;
      a.addEventListener("click", open);
      sec.append(a);
    } else {
      const b = el("button", t("consent_manage"), "button") as HTMLButtonElement;
      b.type = "button";
      b.addEventListener("click", () => open());
      sec.append(b);
    }
    return sec;
  }

  protected async render(sdk: Sdk) {
    if (!sdk.preferences) throw new Error("the full SDK is required");
    const prefs = sdk.preferences;
    // the tag as written, so an org's own strings for a language that is not built in still apply
    const lang = this.getAttribute("lang") || document.documentElement.lang || "en";
    const t = textsOf(lang, this.strings);
    const tp = prefs as Sdk["preferences"] & TopicPrefs;
    const withAspects = this.getAttribute("aspects") !== "off";
    // the same sections the block shows, so the downloaded copy matches the screen
    const include = withAspects ? ["interests", "aspects", "affinities"] : ["interests"];
    const [stored, doc, registry] = await Promise.all([
      prefs.get({ definitions: true }),
      sdk.profile ? sdk.profile({ include }).catch(() => null) : Promise.resolve(null),
      tp?.topics ? tp.topics().catch(() => null) : Promise.resolve(null),
    ]);
    const stated = (stored?.preferences ?? {}) as Record<
      string,
      {
        value: unknown;
        source: string;
        count?: number;
        entries?: { value: string; expiresAt: string | null }[];
        /** PF-71: the aspect this preference is the stated value of. */
        aspect?: string;
      }
    >;
    const interests = ((doc?.interests ?? []) as { node: string; source: string }[]).slice(0, 10);
    const hidden = new Set(
      Array.isArray(stated.not_interested?.value) ? (stated.not_interested.value as string[]) : [],
    );

    const el = (tag: string, text?: string, part?: string) => {
      const e = document.createElement(tag);
      if (text !== undefined) e.textContent = text;
      if (part) e.setAttribute("part", part);
      return e;
    };
    const button = (label: string, onClick: () => Promise<unknown>) => {
      const b = el("button", label, "button") as HTMLButtonElement;
      b.type = "button";
      b.addEventListener("click", async () => {
        b.disabled = true;
        try {
          await onClick();
          await this.render(sdk);
        } catch {
          this.dataset.state = "error";
          b.disabled = false;
        }
      });
      return b;
    };
    const defs = definitionMap(
      (stored as { definitions?: Parameters<typeof definitionMap>[0] } | null)?.definitions,
    );
    // the tag when the page names one, else the browser's: a German browser reads Passform
    const locale =
      this.getAttribute("lang") ||
      (typeof navigator === "undefined" ? "en" : navigator.language || "en");

    const root = el("section");
    root.setAttribute("lang", lang);
    root.setAttribute("dir", /^(ar|he|fa|ur)\b/i.test(lang) ? "rtl" : "ltr");
    root.setAttribute("aria-label", this.getAttribute("heading") ?? t("title"));
    root.append(el("h3", this.getAttribute("heading") ?? t("title"), "heading"));

    root.append(el("h4", t("told_heading")));
    const told = el("ul", undefined, "list");
    // wearers have their own section below, not a JSON dump; hidden_items is a count with its own
    // row (PF-73)
    const keys = Object.keys(stated).filter(
      (k) =>
        k !== "wearers" &&
        k !== "hidden_items" &&
        k !== "aspects" &&
        stated[k]?.source === "stated",
    );
    const hiddenCount = stated.hidden_items?.count ?? 0;
    // PF-71: a stated preference that is an aspect is listed once, here, under the aspect's label
    const aspectDoc = (doc?.aspects ?? null) as Record<string, AspectEntry> | null;
    const toldAspects = new Set(
      keys.flatMap((k) => {
        const a = stated[k]?.aspect;
        return a ? [a] : [];
      }),
    );
    if (!keys.length && !hiddenCount) told.append(el("li", t("nothing_yet"), "item"));
    if (hiddenCount) {
      const li = el("li", `${hiddenCount} hidden ${hiddenCount === 1 ? "item" : "items"} `, "item");
      li.append(button("Clear hidden items", () => prefs.set({ hidden_items: null })));
      told.append(li);
    }
    // PF-75: an entry that expires reads "Zeta (until 31 Jan 2027)"
    const valueText = (k: string) => {
      const e = stated[k]?.entries;
      if (!e?.some((x) => x.expiresAt))
        return showLines(defs[k], stated[k]?.value, locale).join("; ");
      return e
        .map((x) =>
          x.expiresAt
            ? `${x.value} (until ${new Date(x.expiresAt).toLocaleDateString()})`
            : x.value,
        )
        .join(", ");
    };
    const shown = arrange(keys, defs);
    for (const g of shown) {
      if (g.group) told.append(el("li", g.group, "group"));
      for (const k of g.keys) {
        const aspectName = aspectDoc?.[stated[k]?.aspect ?? ""]?.label;
        const text = !defs[k]?.label && aspectName ? aspectName : labelOf(defs[k], k, locale);
        // PF-72: sizes are listed by garment domain, each with its own remove
        const bySize = k === "sizes" ? sizeDomains(stated[k]?.value) : [];
        if (bySize.length) {
          told.append(el("li", `${text}:`, "item"));
          for (const d of bySize) {
            const row = el("li", `${d.line} `, "item");
            row.append(
              button(t("remove", { item: d.name }), () =>
                prefs.set({ sizes: d.rest.length ? d.rest : null }),
              ),
            );
            told.append(row);
          }
          continue;
        }
        const li = el("li", `${text}: ${valueText(k)} `, "item");
        li.append(button(t("remove", { item: text }), () => prefs.set({ [k]: null })));
        told.append(li);
      }
    }
    root.append(told);
    // RC-64: the keyed size preference, one picker per group with its system (size-picker="off" hides it)
    if (defs.size?.type === "size_map" && this.getAttribute("size-picker") !== "off") {
      root.append(
        sizePicker(
          stated.size?.source === "stated" ? stated.size.value : undefined,
          (value) => prefs.set({ size: value }),
          el,
          button,
        ),
      );
    }

    const people = wearerRows(stated.wearers?.value);
    if (people.length) {
      root.append(
        wearersSection(
          people,
          (sdk as Sdk & { wearers?: WearersApi }).wearers,
          (v) => prefs.set(v),
          el,
          button,
        ),
      );
    }
    if (withAspects) {
      const own = (k: string, en: string) => {
        const v = t(k);
        return v === k ? en : v;
      };
      const statedAspects = stated.aspects?.value;
      const clearAspect = prefs.clear as (o?: {
        source?: string;
        aspect?: string;
      }) => Promise<unknown>;
      const block = aspectView({
        aspects: aspectDoc
          ? Object.fromEntries(Object.entries(aspectDoc).filter(([k]) => !toldAspects.has(k)))
          : null,
        affinities: (doc?.affinities ?? null) as Record<string, AffinityEntry> | null,
        stated:
          statedAspects && typeof statedAspects === "object"
            ? (statedAspects as Record<string, unknown>)
            : null,
        el,
        button,
        text: own,
        // A value is stated under the aspect key (one record with the preference, PF-71); null
        // (unknown) and an aspect that is not declarable (422) go through the `aspects` map.
        correct: async (key, value) => {
          const viaMap = () => prefs.set({ aspects: { [key]: value } });
          if (value === null) return viaMap();
          try {
            return (await prefs.set({ [key]: value })) ?? (await viaMap());
          } catch {
            return viaMap();
          }
        },
        undo: (key) => clearAspect({ aspect: key }),
        refresh: () => this.render(sdk),
      });
      if (block) root.append(block);
    }
    if (this.getAttribute("consent") !== "off") {
      const section = await this.consentSection(sdk, t, lang, el, () => this.render(sdk));
      if (section) root.append(section);
    }

    if (registry?.topics.length && tp.setTopic) {
      root.append(messagesSection(tp, registry, stated, el, button, () => this.render(sdk)));
    }

    if (interests.length) {
      root.append(el("h4", t("inferred_heading")));
      const inf = el("ul", undefined, "list");
      for (const i of interests.filter((x) => !hidden.has(x.node))) {
        const li = el(
          "li",
          `${i.node}${i.source === "network" ? ` ${t("from_partners")}` : ""} `,
          "item",
        );
        li.append(
          button(t("not_interested", { item: i.node }), () =>
            prefs.set({ not_interested: [...hidden, i.node] }),
          ),
        );
        inf.append(li);
      }
      root.append(inf);
    }

    const actions = el("p");
    actions.append(button(t("clear_told"), () => prefs.clear()));
    actions.append(
      " ",
      button(t("forget_inferred"), () => prefs.clear({ source: "inferred,network" })),
    );
    actions.append(
      " ",
      button(t("download"), async () => {
        const data = {
          profile: await sdk.profile?.({ include }).catch(() => null),
          preferences: stored,
        };
        const a = el("a") as HTMLAnchorElement;
        a.href = URL.createObjectURL(
          new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
        );
        a.download = "my-data.json";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000); // revoking at once can cancel it
      }),
    );
    const del = this.getAttribute("delete-url");
    const portal = portalOf(this.getAttribute("portal"), sdk);
    if (del && /^(https:\/\/|\/(?!\/))/.test(del)) {
      const a = el("a", "Request a copy or deletion of your data", "link") as HTMLAnchorElement;
      a.href = del;
      actions.append(" ", a);
    }
    root.append(actions);
    if (!del && portal !== "off" && /^https:\/\//.test(portal)) {
      void portalServes(portal).then((ok) => {
        this.dataset.portal = ok ? "ready" : "unavailable";
        if (!ok) return;
        const text = "See what every network site knows about you";
        const a = el("a", text, "link") as HTMLAnchorElement;
        a.href = `${portal.replace(/\/$/, "")}/preferences`;
        actions.append(" ", a);
        root.append(rightsForm(portal, el));
      });
    }
    this.replaceChildren(root);
    this.style.cssText =
      "display:block;padding:var(--bv-pc-gap,1rem);border:var(--bv-pc-border,1px solid #ddd);accent-color:var(--bv-pc-accent,auto)";
    this.dataset.state = "ready";
  }
}
define("bv-preference-centre", BvPreferenceCentre);
