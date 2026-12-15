import type { Draft, PostType } from "./types";

/** querySelector that also pierces open shadow roots (new Reddit uses web components). */
export function deepQuery<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T | null {
  const hit = root.querySelector<T>(selector);
  if (hit) return hit;
  for (const el of root.querySelectorAll("*")) {
    if (el.shadowRoot) {
      const inner = deepQuery<T>(selector, el.shadowRoot);
      if (inner) return inner;
    }
  }
  return null;
}

export function deepQueryAll<T extends Element = HTMLElement>(selector: string, root: ParentNode = document): T[] {
  const out = [...root.querySelectorAll<T>(selector)];
  for (const el of root.querySelectorAll("*")) {
    if (el.shadowRoot) out.push(...deepQueryAll<T>(selector, el.shadowRoot));
  }
  return out;
}

/** Reads the NSFW tag toggle; null if no such control is found. */
export function readNsfw(): boolean | null {
  const candidates = deepQueryAll("button, [role='switch'], [role='checkbox'], input[type='checkbox']");
  for (const c of candidates) {
    const label = `${c.getAttribute("aria-label") ?? ""} ${c.getAttribute("name") ?? ""} ${(c.textContent ?? "").trim().slice(0, 40)}`;
    if (!/\bnsfw\b/i.test(label)) continue;
    const pressed = c.getAttribute("aria-pressed") ?? c.getAttribute("aria-checked");
    if (pressed !== null) return pressed === "true";
    if (c instanceof HTMLInputElement) return c.checked;
    if (c.hasAttribute("pressed")) return true;
    return false;
  }
  return null;
}

function valueOf(el: Element | null): string {
  if (!el) return "";
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) return el.value;
  return (el as HTMLElement).innerText ?? "";
}

export function detectSubreddit(): string {
  const m = location.pathname.match(/^\/r\/([^/]+)\/submit/i);
  if (m) return m[1];
  // /submit page with the community picker: best-effort read of the selected community.
  const picker = deepQuery("[data-testid='community-picker'], shreddit-subreddit-selector");
  const text = picker?.textContent?.match(/r\/([A-Za-z0-9_]+)/);
  return text?.[1] ?? "";
}

export function isSubmitPage(): boolean {
  return /\/submit(\/|$)/i.test(location.pathname);
}

/** False for display:none and visibility:hidden fields, which can hold tokens or editor state. */
function isVisible(el: Element): boolean {
  return el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
}

/** A long unbroken run of base64 / base64url / token characters rather than prose. */
export function looksEncoded(text: string): boolean {
  return text.length >= 200 && /^[A-Za-z0-9+/=_.-]+$/.test(text);
}

/** Every visible text editor except title/search/comment boxes; returns the one with the most text. */
function readBody(titleEl: Element | null): string {
  const editors = deepQueryAll(
    "textarea, [contenteditable]:not([contenteditable='false']), [data-lexical-editor], .ProseMirror, [role='textbox']",
  );
  let best = "";
  for (const e of editors) {
    if (e === titleEl || titleEl?.contains(e) || e.contains(titleEl)) continue;
    if (!isVisible(e)) continue;
    const hint = `${e.getAttribute("name") ?? ""} ${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("placeholder") ?? ""}`;
    if (/title|search|comment/i.test(hint)) continue;
    const text = valueOf(e).trim();
    if (text.length > best.length) best = text;
  }
  return best;
}

export function readDraft(): Draft {
  const titleEl = deepQuery("textarea[name='title'], input[name='title'], [slot='title'] textarea");
  const title = valueOf(titleEl);
  const body = readBody(titleEl);
  const url = valueOf(deepQuery("textarea[name='link'], input[name='link'], input[name='url'], textarea[name='url']")).trim();
  const flairEl = deepQuery("[data-testid='flair-selected'], flair-selector [slot='selected'], .flair-selected");
  const flair = flairEl?.textContent?.trim() ?? "";

  let postType: PostType = "unknown";
  if (url) postType = "link";
  else if (deepQuery("input[type='file']") && !body) postType = "media";
  else postType = "text";

  return { subreddit: detectSubreddit(), title, body, flair, postType, url, nsfw: readNsfw() };
}
