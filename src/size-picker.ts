import {
  groupEntry,
  parseSizeText,
  SIZE_GROUPS,
  SIZE_SYSTEMS,
  type SizeGroupEntry,
  sizeValue,
} from "./size-groups";

/**
 * The "Your sizes" block of <bv-preference-centre> (RC-64): one row per size group (footwear, tops,
 * bottoms, dresses, outerwear) with a system selector and a text field for the sizes, saved as the
 * keyed `size` preference `{"footwear": {"system": "us", "values": ["10.5"]}, "tops": ["M"]}`. A
 * group left empty is left out; saving with every group empty clears the preference. A stored flat
 * list is shown as text above the block and replaced when the visitor saves. DOM APIs only: every
 * value is text.
 */
export function sizePicker(
  current: unknown,
  save: (value: Record<string, unknown> | null) => Promise<unknown>,
  el: (tag: string, text?: string, part?: string) => HTMLElement,
  button: (label: string, onClick: () => Promise<unknown>) => HTMLElement,
): HTMLElement {
  const sec = el("section", undefined, "sizes");
  sec.append(el("h4", "Your sizes"));
  const stored =
    typeof current === "object" && current !== null && !Array.isArray(current)
      ? (current as Record<string, unknown>)
      : {};
  const rows: Record<string, { system: HTMLSelectElement; sizes: HTMLInputElement }> = {};
  for (const group of SIZE_GROUPS) {
    const have = groupEntry(stored[group]);
    const row = el("div", undefined, "size-group");
    const id = `bv-size-${group}`;
    const label = el("label", group, "size-label") as HTMLLabelElement;
    label.htmlFor = id;
    const system = el("select", undefined, "size-system") as HTMLSelectElement;
    system.setAttribute("aria-label", `${group} sizing system`);
    for (const s of ["", ...SIZE_SYSTEMS]) {
      const o = document.createElement("option");
      o.value = s;
      o.textContent = s ? s.toUpperCase() : "System";
      system.append(o);
    }
    system.value = have?.system ?? "";
    const sizes = el("input", undefined, "size-values") as HTMLInputElement;
    sizes.id = id;
    sizes.type = "text";
    sizes.placeholder = "10.5, 11";
    sizes.value = (have?.values ?? []).join(", ");
    row.append(label, system, sizes);
    sec.append(row);
    rows[group] = { system, sizes };
  }
  sec.append(
    button("Save sizes", () => {
      const entries: Record<string, SizeGroupEntry> = {};
      for (const [group, r] of Object.entries(rows)) {
        const values = parseSizeText(r.sizes.value);
        entries[group] = r.system.value ? { system: r.system.value, values } : { values };
      }
      return save(sizeValue(entries));
    }),
  );
  return sec;
}
