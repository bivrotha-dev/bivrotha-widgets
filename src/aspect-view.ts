/**
 * The "What we know about you" block of <bv-preference-centre> (PF-122): every aspect value the
 * site holds of the visitor, grouped by domain, with where it came from, and two ways to put a wrong
 * one right: "Correct it" (written to preferences.aspects[key], stated, so inference never overwrites
 * it) or "Don't use this" (null: do not hold, derive or infer it). Corrected rows show "You corrected
 * this" and unknown ones are listed apart; both have an undo that removes the entry. DOM APIs only
 * (no innerHTML): every value is text. Parts: aspects, domain, aspect, source, dialog.
 */
export interface AspectEntry {
  value: unknown;
  source: string;
  label?: string;
  domain?: string;
  type?: string;
  values?: string[];
  from?: string[];
  unknown?: boolean;
}
export interface AffinityEntry {
  score: number;
  via: string[];
  label?: string;
  domain?: string;
  type?: string;
  values?: string[];
}
export type RowSource = "told" | "activity" | "worked_out" | "guess" | "corrected" | "unknown";
export interface Row {
  key: string;
  label: string;
  domain: string;
  value: unknown;
  source: RowSource;
  from: string[];
  type?: string;
  values?: string[];
}

/** Most rows shown before "show all". */
export const MAX_ROWS = 200;

const words = (k: string) => k.split(".").slice(1).join(" ").replaceAll("_", " ");

/** One row per aspect value or guess, sorted by domain then label. `corrected` holds the keys the visitor stated. */
export function rows(
  aspects: Record<string, AspectEntry> | null | undefined,
  affinities: Record<string, AffinityEntry> | null | undefined,
  corrected: ReadonlySet<string> = new Set(),
): Row[] {
  const out: Row[] = [];
  const name = (k: string) => aspects?.[k]?.label ?? affinities?.[k]?.label ?? words(k);
  for (const [key, a] of Object.entries(aspects ?? {})) {
    const source: RowSource = a.unknown
      ? "unknown"
      : corrected.has(key)
        ? "corrected"
        : a.source === "declared"
          ? "told"
          : a.source === "observed"
            ? "activity"
            : "worked_out";
    out.push({
      key,
      label: a.label ?? words(key),
      domain: a.domain ?? key.split(".")[0] ?? "",
      value: a.unknown ? null : a.value,
      source,
      from: (a.from ?? []).map(name),
      ...(a.type ? { type: a.type } : {}),
      ...(a.values ? { values: a.values } : {}),
    });
  }
  for (const [key, g] of Object.entries(affinities ?? {})) {
    if (aspects?.[key]) continue;
    out.push({
      key,
      label: g.label ?? words(key),
      domain: g.domain ?? key.split(".")[0] ?? "",
      value: null,
      source: "guess",
      from: g.via.map(name),
      ...(g.type ? { type: g.type } : {}),
      ...(g.values ? { values: g.values } : {}),
    });
  }
  return out.sort((a, b) => a.domain.localeCompare(b.domain) || a.label.localeCompare(b.label));
}

export const SOURCE_TEXT: Record<RowSource, string> = {
  told: "You told us",
  activity: "From your activity",
  worked_out: "Worked out from your other answers",
  guess: "Our guess",
  corrected: "You corrected this",
  unknown: "You asked us not to use this",
};

/** The tag of a row, with the labels of what a worked-out value or a guess comes from. */
export const sourceText = (
  r: Row,
  text: (s: RowSource) => string = (s) => SOURCE_TEXT[s],
): string =>
  (r.source === "worked_out" || r.source === "guess") && r.from.length
    ? `${text(r.source)}: ${r.from.join(", ")}`
    : text(r.source);

export type Kind = "select" | "multiselect" | "boolean" | "number" | "date" | "text";
export const kindOf = (r: Pick<Row, "type" | "values">): Kind =>
  r.type === "enum" && r.values?.length
    ? "select"
    : r.type === "multi_enum" && r.values?.length
      ? "multiselect"
      : r.type === "boolean"
        ? "boolean"
        : r.type === "number" || r.type === "integer" || r.type === "ratio"
          ? "number"
          : r.type === "date"
            ? "date"
            : "text";

/** The typed value of a field's text, or undefined when it does not fit the kind. */
export function parse(kind: Kind, raw: string | string[]): unknown {
  if (kind === "multiselect") return Array.isArray(raw) && raw.length ? raw : undefined;
  const s = Array.isArray(raw) ? (raw[0] ?? "") : raw;
  if (!s.trim()) return undefined;
  if (kind === "boolean") return s === "true" ? true : s === "false" ? false : undefined;
  if (kind === "number") return Number.isFinite(Number(s)) ? Number(s) : undefined;
  return s.trim();
}

const show = (v: unknown): string =>
  v === null || v === undefined
    ? "-"
    : Array.isArray(v)
      ? v.join(", ")
      : typeof v === "boolean"
        ? v
          ? "Yes"
          : "No"
        : typeof v === "object"
          ? JSON.stringify(v)
          : String(v);

const title = (d: string) => {
  const w = d.replaceAll("_", " ");
  return w.charAt(0).toUpperCase() + w.slice(1);
};

type El = (tag: string, text?: string, part?: string) => HTMLElement;
export interface AspectViewOptions {
  aspects: Record<string, AspectEntry> | null | undefined;
  affinities: Record<string, AffinityEntry> | null | undefined;
  /** The stated `aspects` preference: key -> corrected value, or null for "do not use". */
  stated: Record<string, unknown> | null | undefined;
  el: El;
  /** A button that runs `onClick` and re-renders the widget. */
  button: (label: string, onClick: () => Promise<unknown>) => HTMLElement;
  /** Text by key with the English default: a page's `strings` can reword any of them. */
  text: (key: string, en: string) => string;
  /** Writes preferences.aspects[key] = value (null: do not use). */
  correct: (key: string, value: unknown) => Promise<unknown>;
  /** Removes the entry (back to letting the data decide). */
  undo: (key: string) => Promise<unknown>;
  /** Re-renders the widget after a dialog save. */
  refresh: () => Promise<unknown>;
}

/** The block, or null when there is nothing to show. */
export function aspectView(o: AspectViewOptions): HTMLElement | null {
  const stated = o.stated ?? {};
  const corrected = new Set(
    Object.entries(stated)
      .filter(([, v]) => v !== null)
      .map(([k]) => k),
  );
  const all = rows(o.aspects, o.affinities, corrected);
  if (!all.length) return null;
  const { el, text } = o;
  const label = (s: RowSource) => text(`aspect_source_${s}`, SOURCE_TEXT[s]);
  const known = all.filter((r) => r.source !== "unknown");
  const unknown = all.filter((r) => r.source === "unknown");

  const sec = el("section", undefined, "aspects");
  sec.setAttribute("aria-label", text("aspects_heading", "What we know about you"));
  sec.append(el("h4", text("aspects_heading", "What we know about you")));

  const dialog = document.createElement("dialog") as HTMLDialogElement;
  dialog.setAttribute("part", "dialog");
  dialog.setAttribute("aria-label", text("aspect_wrong", "This is wrong"));
  const ask = (r: Row) => {
    const kind = kindOf(r);
    let raw: string | string[] = kind === "multiselect" ? [] : "";
    let mode: "correct" | "unknown" = "correct";
    const form = el("form") as HTMLFormElement;
    form.append(el("p", r.label));
    const choose = (m: "correct" | "unknown", caption: string) => {
      const l = el("label");
      const radio = el("input") as HTMLInputElement;
      radio.type = "radio";
      radio.name = "mode";
      radio.checked = m === mode;
      radio.addEventListener("change", () => {
        mode = m;
        save.disabled = mode === "correct" && parse(kind, raw) === undefined;
      });
      l.append(radio, ` ${caption}`);
      return l;
    };
    const save = el("button", text("aspect_save", "Save"), "button") as HTMLButtonElement;
    save.type = "submit";
    save.disabled = true;
    const sync = () => {
      save.disabled = mode === "correct" && parse(kind, raw) === undefined;
    };
    form.append(choose("correct", text("aspect_correct", "Correct it")));
    let field: HTMLElement;
    if (kind === "select" || kind === "boolean" || kind === "multiselect") {
      const s = el("select") as HTMLSelectElement;
      s.multiple = kind === "multiselect";
      s.setAttribute("aria-label", `${text("aspect_new_value", "New value")}: ${r.label}`);
      if (kind !== "multiselect") s.append(el("option", "") as HTMLOptionElement);
      for (const v of kind === "boolean" ? ["true", "false"] : (r.values ?? [])) {
        const op = el(
          "option",
          kind === "boolean" ? (v === "true" ? "Yes" : "No") : v,
        ) as HTMLOptionElement;
        op.value = v;
        s.append(op);
      }
      s.addEventListener("change", () => {
        raw = kind === "multiselect" ? [...s.selectedOptions].map((x) => x.value) : s.value;
        sync();
      });
      field = s;
    } else {
      const i = el("input") as HTMLInputElement;
      i.type = kind === "number" ? "number" : kind === "date" ? "date" : "text";
      if (kind === "number") i.step = "any";
      i.setAttribute("aria-label", `${text("aspect_new_value", "New value")}: ${r.label}`);
      i.addEventListener("input", () => {
        raw = i.value;
        sync();
      });
      field = i;
    }
    form.append(field, choose("unknown", text("aspect_unknown", "Don't use this")));
    const cancel = el("button", text("aspect_cancel", "Cancel"), "button") as HTMLButtonElement;
    cancel.type = "button";
    cancel.addEventListener("click", () => dialog.close());
    form.append(save, " ", cancel);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const value = mode === "unknown" ? null : parse(kind, raw);
      if (mode === "correct" && value === undefined) return;
      save.disabled = true;
      try {
        await o.correct(r.key, value);
        dialog.close();
        await o.refresh();
      } catch {
        save.disabled = false;
      }
    });
    dialog.replaceChildren(form);
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  };

  const shown = known.slice(0, MAX_ROWS);
  let domainEl: HTMLElement | null = null;
  let list: HTMLElement | null = null;
  let last = "";
  const draw = (r: Row) => {
    if (r.domain !== last || !domainEl || !list) {
      last = r.domain;
      domainEl = el("div", undefined, "domain");
      domainEl.append(el("h5", title(r.domain)));
      list = el("ul", undefined, "list");
      domainEl.append(list);
      sec.append(domainEl);
    }
    const li = el("li", `${r.label}: ${show(r.value)} `, "aspect");
    li.append(el("span", `(${sourceText(r, label)}) `, "source"));
    if (r.source === "corrected")
      li.append(o.button(text("aspect_undo", "Undo"), () => o.undo(r.key)));
    else {
      const b = el("button", text("aspect_wrong", "This is wrong"), "button") as HTMLButtonElement;
      b.type = "button";
      b.addEventListener("click", () => ask(r));
      li.append(b);
    }
    list.append(li);
  };
  for (const r of shown) draw(r);
  if (known.length > MAX_ROWS) {
    const more = el(
      "button",
      `${text("aspect_show_all", "Show all")} ${known.length}`,
      "button",
    ) as HTMLButtonElement;
    more.type = "button";
    more.addEventListener("click", () => {
      for (const r of known.slice(MAX_ROWS)) draw(r);
      more.remove();
    });
    sec.append(more);
  }
  if (unknown.length) {
    sec.append(el("h5", text("aspects_unknown_heading", "You asked us not to use")));
    const ul = el("ul", undefined, "list");
    for (const r of unknown) {
      const li = el("li", `${r.label} `, "aspect");
      li.append(o.button(text("aspect_undo", "Undo"), () => o.undo(r.key)));
      ul.append(li);
    }
    sec.append(ul);
  }
  sec.append(dialog);
  return sec;
}
