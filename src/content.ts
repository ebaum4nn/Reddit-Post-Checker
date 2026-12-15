import { isSubmitPage, looksEncoded, readDraft } from "./selectors";
import { ageLabel } from "./profile";
import type { Draft, Request, Response, UserProfile, Verdict, Violation } from "./types";

const COLORS = { pass: "#2e7d32", warn: "#ed6c02", fail: "#c62828" } as const;

let host: HTMLElement | null = null;
let panel: HTMLElement | null = null;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, css = "", text = ""): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (css) e.style.cssText = css;
  if (text) e.textContent = text;
  return e;
}

function mount() {
  if (host) return;
  host = el("div", "position:fixed;bottom:16px;right:16px;z-index:2147483647;font:13px system-ui,sans-serif;");
  const root = host.attachShadow({ mode: "open" });
  const btn = el("button", "padding:8px 14px;border-radius:999px;border:0;background:#ff4500;color:#fff;font-weight:600;cursor:pointer;box-shadow:0 2px 8px #0005;", "Check rules");
  panel = el("div", "display:none;width:340px;max-height:60vh;overflow:auto;margin-bottom:8px;padding:12px;border-radius:10px;background:#fff;color:#222;box-shadow:0 4px 16px #0006;");
  root.append(panel, btn);
  btn.addEventListener("click", () => run(btn));
  document.body.append(host);
}

function unmount() {
  host?.remove();
  host = panel = null;
}

function show(nodes: Node[]) {
  if (!panel) return;
  panel.replaceChildren(...nodes);
  panel.style.display = "block";
}

function violationCard(v: Violation): HTMLElement {
  const card = el("div", `border-left:4px solid ${COLORS[v.severity === "info" ? "warn" : v.severity]};padding:4px 8px;margin:8px 0;`);
  card.append(el("div", "font-weight:600;", `${v.rule} (${v.severity})`));
  if (v.quote_from_draft) card.append(el("div", "font-style:italic;color:#555;", `“${v.quote_from_draft}”`));
  if (v.explanation) card.append(el("div", "", v.explanation));
  if (v.suggested_fix) card.append(el("div", "color:#2e7d32;margin-top:4px;", `Fix: ${v.suggested_fix}`));
  return card;
}

function profileBlock(p: UserProfile, sub: string): HTMLElement {
  const box = el("div", "margin:8px 0;padding:6px 8px;background:#f4f4f4;border-radius:6px;font-size:12px;color:#444;");
  box.append(
    el("div", "font-weight:600;", `u/${p.name} · ${ageLabel(p.createdUtc)} old · ${p.totalKarma.toLocaleString()} karma`),
    el("div", "", `In r/${sub}: ${p.postsInSub} posts, ${p.commentsInSub} comments (last 100 of each)`),
    el("div", "", `${p.linkPostPct}% link posts · ${p.removedRecentPosts} recent removals`),
  );
  return box;
}

function render(verdict: Verdict, pre: Violation[], profile: UserProfile | null | undefined, draft: Draft) {
  const sub = draft.subreddit;
  const all = [...pre, ...verdict.violations];
  const score = verdict.score === undefined ? "" : `  ${verdict.score}/100`;
  const nodes: Node[] = [
    el("div", `font-weight:700;font-size:15px;color:${COLORS[verdict.overall]};`, `${verdict.overall.toUpperCase()}${score}`),
  ];
  const read = `Read from composer: title ${draft.title.length} chars · body ${draft.body.length} chars · link ${draft.url || "none"} · flair ${draft.flair || "none"} · NSFW ${draft.nsfw === null ? "?" : draft.nsfw ? "on" : "off"}`;
  nodes.push(el("div", "color:#888;font-size:11px;margin:4px 0;", read));
  if (profile) nodes.push(profileBlock(profile, sub));
  else nodes.push(el("div", "color:#888;font-size:12px;margin:6px 0;", "Profile unavailable (not logged in?), so age and karma rules weren't checked."));
  if (!all.length) nodes.push(el("div", "margin:8px 0;", "No rule violations found."));
  all.forEach((v) => nodes.push(violationCard(v)));
  if (verdict.missing_info.length)
    nodes.push(el("div", "color:#555;margin-top:8px;", `Couldn't judge: ${verdict.missing_info.join("; ")}`));
  nodes.push(el("div", "color:#888;font-size:11px;margin-top:10px;", "Passing doesn't guarantee approval: AutoModerator and mod norms aren't visible."));
  show(nodes);
}

async function run(btn: HTMLButtonElement) {
  const draft = readDraft();
  if (!draft.subreddit) return show([el("div", "", "Pick a community first so I know which rules to check.")]);
  if (!draft.title) return show([el("div", "", "Couldn't read a title from the composer.")]);
  if (looksEncoded(draft.body)) return show([el("div", `color:${COLORS.fail};`, "Couldn't read the post body, so nothing was checked.")]);

  btn.disabled = true;
  btn.textContent = "Checking…";
  try {
    const res: Response = await chrome.runtime.sendMessage({ type: "check", draft } satisfies Request);
    if (res.ok) render(res.verdict, res.precheck, res.profile, draft);
    else show([el("div", `color:${COLORS.fail};`, res.error)]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    show([
      el(
        "div",
        `color:${COLORS.fail};`,
        /context invalidated/i.test(msg) ? "The extension was reloaded. Refresh this page and try again." : msg,
      ),
    ]);
  } finally {
    btn.disabled = false;
    btn.textContent = "Check rules";
  }
}

// Reddit is a SPA: re-evaluate on navigation.
function sync() {
  if (isSubmitPage()) mount();
  else unmount();
}
sync();
setInterval(sync, 1000);
