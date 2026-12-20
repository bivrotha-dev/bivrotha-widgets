import { define, type Sdk, Widget } from "./base";

/**
 * <bv-aspect-form keys="marketplace_seller.fulfilment_method,demographics.household_size" locale="en">
 *
 * Asks the visitor for aspects (PF-57). It fetches the public question descriptors for `keys`
 * (`GET <api>/api/v1/aspects/questions`, no login) once, draws one native control per aspect (a
 * checkbox, a select, a group of checkboxes for several, a number, a date or text) with the
 * question as its label and the aspect's help as a hint, fills each from the visitor's profile and,
 * on submit, calls `sdk.trait()` with only the values that changed, which stores them as stated.
 * The SDK sends nothing without consent. Aspects that cannot be asked (`declarable: false`) are
 * skipped with a console warning; aspects that need explicit consent are skipped unless
 * `explicit-consent="<category>"` names the category the visitor agreed to. Fires
 * `bv-aspect-form:saved` with `{ values }`. Attributes: `keys`, `locale`, `api` (origin of the
 * Bivrotha app; default https://app.bivrotha.com), `heading`, `submit-label`. Themeable with
 * CSS custom properties (--bv-af-gap, --bv-af-border, --bv-af-accent) and `part` names (form, heading,
 * field, label, hint, input, button, status). DOM APIs only (no innerHTML): every value is text.
 */
const DEFAULT_API = "https://app.bivrotha.com";

interface Question {
  key: string;
  question: string;
  help: string;
  input: "checkbox" | "select" | "multiselect" | "number" | "date" | "datetime" | "text" | null;
  options: { value: string; label: string }[] | null;
  unit: string | null;
  min: number | null;
  max: number | null;
  step: number | null;
  declarable: boolean;
  consent: { explicit: string | null };
}

/** The aspects the form draws: askable, and not behind explicit consent the page has not named. */
export function askable(items: Question[], explicit: string | null): Question[] {
  return items.filter((q) => {
    if (!q.declarable || !q.input) {
      console.warn(`bv-aspect-form: ${q.key} cannot be asked and is skipped`);
      return false;
    }
    return (
      !q.consent.explicit ||
      q.consent.explicit === `explicit:${explicit}` ||
      q.consent.explicit === explicit
    );
  });
}

type Control = { read(): unknown; set(v: unknown): void };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class BvAspectForm extends Widget {
  static observedAttributes = ["keys", "locale", "api", "explicit-consent"];

  protected async render(sdk: Sdk) {
    const keys = (this.getAttribute("keys") ?? "")
      .split(",")
      .map((k) => k.trim())
      .filter(Boolean);
    if (!keys.length) throw new Error("keys is required");
    const n = this.seq;
    const api = (this.getAttribute("api") ?? DEFAULT_API).replace(/\/$/, "");
    const q = new URLSearchParams({ keys: keys.join(",") });
    const locale = this.getAttribute("locale");
    if (locale) q.set("locale", locale);
    const [res, profile] = await Promise.all([
      fetch(`${api}/api/v1/aspects/questions?${q}`),
      sdk.profile ? sdk.profile().catch(() => null) : Promise.resolve(null),
    ]);
    if (!res.ok) throw new Error(`questions ${res.status}`);
    const items = askable(
      ((await res.json()) as { items: Question[] }).items,
      this.getAttribute("explicit-consent"),
    );
    if (n !== this.seq) return;
    if (!items.length) {
      this.restore();
      this.dataset.state = "empty";
      return;
    }

    const el = <T extends HTMLElement = HTMLElement>(tag: string, text?: string, part?: string) => {
      const e = document.createElement(tag) as T;
      if (text !== undefined) e.textContent = text;
      if (part) e.setAttribute("part", part);
      return e;
    };
    const form = el<HTMLFormElement>("form", undefined, "form");
    form.style.display = "grid";
    form.style.gap = "var(--bv-af-gap, 12px)";
    const heading = this.getAttribute("heading");
    if (heading) form.append(el("h3", heading, "heading"));
    const controls = new Map<string, Control>();
    const initial = new Map<string, unknown>();
    const have = (profile ?? {}) as Record<string, unknown>;

    items.forEach((it, i) => {
      const id = `bv-af-${i}-${it.key.replace(/[^a-z0-9]/gi, "-")}`;
      const field = el("div", undefined, "field");
      const hint = el("small", it.help, "hint");
      hint.id = `${id}-hint`;
      let control: Control;
      if (it.input === "multiselect") {
        const set = el<HTMLFieldSetElement>("fieldset", undefined, "field");
        set.append(el("legend", it.question, "label"));
        const boxes = (it.options ?? []).map((o) => {
          const l = el<HTMLLabelElement>("label", undefined, "label");
          const b = el<HTMLInputElement>("input", undefined, "input");
          b.type = "checkbox";
          b.value = o.value;
          l.append(b, ` ${o.label}`);
          set.append(l);
          return b;
        });
        set.setAttribute("aria-describedby", hint.id);
        control = {
          read: () => boxes.filter((b) => b.checked).map((b) => b.value),
          set: (v) => {
            const on = new Set(Array.isArray(v) ? v.map(String) : []);
            for (const b of boxes) b.checked = on.has(b.value);
          },
        };
        form.append(set, hint);
        controls.set(it.key, control);
      } else {
        const label = el<HTMLLabelElement>("label", it.question, "label");
        label.htmlFor = id;
        let input: HTMLInputElement | HTMLSelectElement;
        if (it.input === "select") {
          const s = el<HTMLSelectElement>("select", undefined, "input");
          s.append(el<HTMLOptionElement>("option", "", "input"));
          for (const o of it.options ?? []) {
            const opt = el<HTMLOptionElement>("option", o.label);
            opt.value = o.value;
            s.append(opt);
          }
          input = s;
          control = {
            read: () => s.value || null,
            set: (v) => {
              s.value = v == null ? "" : String(v);
            },
          };
        } else {
          const t = el<HTMLInputElement>("input", undefined, "input");
          input = t;
          if (it.input === "checkbox") {
            t.type = "checkbox";
            control = {
              read: () => t.checked,
              set: (v) => {
                t.checked = v === true;
              },
            };
          } else if (it.input === "number") {
            t.type = "number";
            if (it.min !== null) t.min = String(it.min);
            if (it.max !== null) t.max = String(it.max);
            if (it.step !== null) t.step = String(it.step);
            control = {
              read: () => (t.value === "" ? null : Number(t.value)),
              set: (v) => {
                t.value = typeof v === "number" ? String(v) : "";
              },
            };
          } else {
            t.type =
              it.input === "date" ? "date" : it.input === "datetime" ? "datetime-local" : "text";
            control = {
              read: () => t.value || null,
              set: (v) => {
                t.value = v == null ? "" : String(v);
              },
            };
          }
        }
        input.id = id;
        input.name = it.key;
        input.setAttribute("aria-describedby", hint.id);
        field.append(label, input);
        if (it.unit) field.append(el("span", ` ${it.unit}`));
        form.append(field, hint);
        controls.set(it.key, control);
      }
      control.set(have[it.key]);
      initial.set(it.key, control.read());
    });

    const status = el("p", undefined, "status");
    status.setAttribute("role", "status");
    const submit = el<HTMLButtonElement>(
      "button",
      this.getAttribute("submit-label") ?? "Save",
      "button",
    );
    submit.type = "submit";
    form.append(submit, status);
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const values: Record<string, unknown> = {};
      for (const [k, c] of controls) {
        const v = c.read();
        if (!same(v, initial.get(k))) values[k] = v;
      }
      if (!Object.keys(values).length) {
        status.textContent = "Nothing changed.";
        return;
      }
      if (!sdk.trait) {
        status.textContent = "This page cannot save answers.";
        return;
      }
      sdk.trait(values);
      for (const k of Object.keys(values)) initial.set(k, values[k]);
      status.textContent = "Saved.";
      this.emit("bv-aspect-form:saved", { values });
    });
    this.replaceChildren(form);
    this.markPainted();
  }
}

define("bv-aspect-form", BvAspectForm);
