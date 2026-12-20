/** The "People you shop for" section of <bv-preference-centre> (PF-20): wearers with a remove button each. */

/** A wearer as the preference centre shows it (the `wearers` preference value). */
export interface WearerRow {
  id: string;
  label: string;
  relation: string;
  sizes?: Record<string, string[]>;
  stale?: boolean;
  confidence?: number;
}

/** The SDK's wearer calls (full SDK `wearers`); absent in older SDKs, then `set` of the preference is used. */
export interface WearersApi {
  remove?(id: string): Promise<unknown>;
}

/** The wearers in a stated `wearers` value; anything that is not a list of {id, label} is dropped. */
export function wearerRows(value: unknown): WearerRow[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (w): w is WearerRow =>
      !!w && typeof w === "object" && typeof w.id === "string" && typeof w.label === "string",
  );
}

/** `Mia (child): 3Y, M`; sizes are text, never markup. */
export function wearerText(w: WearerRow): string {
  const sizes = [...new Set(Object.values(w.sizes ?? {}).flat())].join(", ");
  return `${w.label} (${w.relation})${sizes ? `: ${sizes}` : ""}${w.stale ? " - may be out of date" : ""}`;
}

/**
 * One list item per wearer, each with "Remove <label>". Removal goes through `wearers.remove` when
 * the SDK has it, else rewrites the `wearers` preference without that entry. DOM APIs only.
 */
export function wearersSection(
  rows: WearerRow[],
  api: WearersApi | undefined,
  setPref: (values: Record<string, unknown>) => Promise<unknown>,
  el: (tag: string, text?: string, part?: string) => HTMLElement,
  button: (label: string, onClick: () => Promise<unknown>) => HTMLElement,
): HTMLElement {
  const sec = el("section", undefined, "wearers");
  sec.append(el("h4", "People you shop for"));
  const list = el("ul", undefined, "list");
  for (const w of rows) {
    const li = el("li", `${wearerText(w)} `, "item");
    li.append(
      button(`Remove ${w.label}`, () =>
        api?.remove
          ? api.remove(w.id)
          : setPref({
              wearers: rows
                .filter((x) => x.id !== w.id)
                .map(({ stale: _s, confidence: _c, ...x }) => x),
            }),
      ),
    );
    list.append(li);
  }
  sec.append(list);
  return sec;
}
