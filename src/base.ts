export interface Sdk {
  features(patterns: string[]): Promise<Record<string, unknown>>;
  recommend(o: { slot: string; catalog: string; limit?: number }): Promise<Item[]>;
  track?(name: string, props?: Record<string, unknown>): void;
  /** Present in the full SDK: the visitor's profile document and stated preferences. */
  profile?(o?: { include?: string[] }): Promise<Record<string, unknown> | null>;
  preferences?: {
    get(): Promise<Record<string, unknown> | null>;
    set(values: Record<string, unknown>): Promise<Record<string, unknown> | null>;
    clear(): Promise<Record<string, unknown> | null>;
  };
}
export interface Item {
  id: string;
  title?: string;
  url?: string;
  image?: string;
  [k: string]: unknown;
}

/** The SDK is injected via the `sdk` property, else read from `window.bivrotha`. */
export abstract class Widget extends HTMLElement {
  sdk?: Sdk;
  protected abstract render(sdk: Sdk): Promise<void>;
  connectedCallback() {
    const sdk = this.sdk ?? (globalThis as { bivrotha?: Sdk }).bivrotha;
    if (!sdk) return;
    // Failure (no consent, network) leaves the server-rendered fallback content untouched.
    this.render(sdk).catch(() => {
      this.dataset.state = "error";
    });
  }
}

const SAFE = /^(https?:\/\/|\/(?!\/))/i;
export const safeUrl = (u: unknown): string | undefined =>
  typeof u === "string" && SAFE.test(u) ? u : undefined;

/** Builds a list of item cards with DOM APIs only (no innerHTML). */
export function renderItems(host: HTMLElement, items: Item[], sdk: Sdk, slot: string) {
  const ul = document.createElement("ul");
  for (const it of items) {
    const li = document.createElement("li");
    const a = document.createElement("a");
    const href = safeUrl(it.url);
    if (href) a.href = href;
    const img = safeUrl(it.image);
    if (img) {
      const i = document.createElement("img");
      i.src = img;
      i.alt = "";
      i.loading = "lazy";
      a.append(i);
    }
    const t = document.createElement("span");
    t.textContent = String(it.title ?? it.id);
    a.append(t);
    a.addEventListener("click", () => sdk.track?.("widget_click", { slot, item: it.id }));
    li.append(a);
    ul.append(li);
  }
  host.replaceChildren(ul);
}

export const define = (name: string, ctor: CustomElementConstructor) => {
  if (!customElements.get(name)) customElements.define(name, ctor);
};
