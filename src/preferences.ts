import { define, type Sdk, Widget } from "./base";

/**
 * <bv-preference-centre delete-url="/privacy/delete" heading="What we know about you">
 *
 * The visitor's own view (PREF-4): what they told us (edit or remove each value), what we inferred
 * (interests, each with "not interested"), and "clear everything". With `delete-url` it links to
 * the site's access and deletion request page. Themeable with CSS custom properties
 * (--bv-pc-gap, --bv-pc-border, --bv-pc-accent) and `part` names (heading, list, item, button).
 * DOM APIs only (no innerHTML): every value is text.
 */
export class BvPreferenceCentre extends Widget {
  protected async render(sdk: Sdk) {
    if (!sdk.preferences) throw new Error("the full SDK is required");
    const prefs = sdk.preferences;
    const [stored, doc] = await Promise.all([
      prefs.get(),
      sdk.profile
        ? sdk.profile({ include: ["interests"] }).catch(() => null)
        : Promise.resolve(null),
    ]);
    const stated = (stored?.preferences ?? {}) as Record<
      string,
      { value: unknown; source: string }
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
    const show = (v: unknown) =>
      Array.isArray(v) ? v.join(", ") : typeof v === "object" ? JSON.stringify(v) : String(v);

    const root = el("section");
    root.setAttribute("aria-label", this.getAttribute("heading") ?? "Your preferences");
    root.append(el("h3", this.getAttribute("heading") ?? "What we know about you", "heading"));

    root.append(el("h4", "What you told us"));
    const told = el("ul", undefined, "list");
    const keys = Object.keys(stated).filter((k) => stated[k]?.source === "stated");
    if (!keys.length) told.append(el("li", "Nothing yet.", "item"));
    for (const k of keys) {
      const li = el("li", `${k.replaceAll("_", " ")}: ${show(stated[k]?.value)} `, "item");
      li.append(button(`Remove ${k.replaceAll("_", " ")}`, () => prefs.set({ [k]: null })));
      told.append(li);
    }
    root.append(told);

    if (interests.length) {
      root.append(el("h4", "What we inferred from your visits"));
      const inf = el("ul", undefined, "list");
      for (const i of interests.filter((x) => !hidden.has(x.node))) {
        const li = el(
          "li",
          `${i.node}${i.source === "network" ? " (from partner sites)" : ""} `,
          "item",
        );
        li.append(
          button(`Not interested in ${i.node}`, () =>
            prefs.set({ not_interested: [...hidden, i.node] }),
          ),
        );
        inf.append(li);
      }
      root.append(inf);
    }

    const actions = el("p");
    actions.append(button("Clear everything you told us", () => prefs.clear()));
    const del = this.getAttribute("delete-url");
    if (del && /^(https:\/\/|\/(?!\/))/.test(del)) {
      const a = el("a", "Request a copy or deletion of your data", "link") as HTMLAnchorElement;
      a.href = del;
      actions.append(" ", a);
    }
    root.append(actions);
    this.replaceChildren(root);
    this.style.cssText =
      "display:block;padding:var(--bv-pc-gap,1rem);border:var(--bv-pc-border,1px solid #ddd);accent-color:var(--bv-pc-accent,auto)";
    this.dataset.state = "ready";
  }
}
define("bv-preference-centre", BvPreferenceCentre);
