import type { Draft, PostRequirements, Violation } from "./types";

function v(rule: string, explanation: string, quote = "", fix = ""): Violation {
  return { rule, severity: "fail", quote_from_draft: quote, explanation, suggested_fix: fix };
}

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function findHit(haystack: string, needles?: string[] | null): string | undefined {
  const lower = haystack.toLowerCase();
  return (needles ?? []).find((n) => n && lower.includes(n.toLowerCase()));
}

/** Deterministic checks against Reddit's machine-readable post requirements. No model involved. */
export function precheck(draft: Draft, req: PostRequirements | null): Violation[] {
  if (!req) return [];
  const out: Violation[] = [];
  const len = draft.title.length;

  if (req.title_text_min_length && len < req.title_text_min_length)
    out.push(v("Title length", `Title is ${len} characters; minimum is ${req.title_text_min_length}.`, draft.title));
  if (req.title_text_max_length && len > req.title_text_max_length)
    out.push(v("Title length", `Title is ${len} characters; maximum is ${req.title_text_max_length}.`, draft.title));

  for (const s of req.title_required_strings ?? [])
    if (s && !draft.title.toLowerCase().includes(s.toLowerCase()))
      out.push(v("Title requirement", `Title must contain "${s}".`, draft.title));

  const badTitle = findHit(draft.title, req.title_blacklisted_strings);
  if (badTitle) out.push(v("Banned title text", `Title contains banned text "${badTitle}".`, badTitle));

  const badBody = findHit(draft.body, req.body_blacklisted_strings);
  if (badBody) out.push(v("Banned body text", `Body contains banned text "${badBody}".`, badBody));

  for (const s of req.body_required_strings ?? [])
    if (s && !draft.body.toLowerCase().includes(s.toLowerCase()))
      out.push(v("Body requirement", `Body must contain "${s}".`));

  if (req.is_flair_required && !draft.flair)
    out.push(v("Flair", "This subreddit requires post flair and none is selected."));

  if (draft.postType === "text" && req.body_restriction_policy === "required" && !draft.body.trim())
    out.push(v("Body required", "This subreddit requires body text."));
  if (draft.postType === "text" && req.body_restriction_policy === "notAllowed" && draft.body.trim())
    out.push(v("Body not allowed", "This subreddit doesn't allow body text."));
  if (draft.postType === "link" && req.link_restriction_policy === "notAllowed")
    out.push(v("Links not allowed", "This subreddit doesn't allow link posts."));

  if (draft.postType === "link") {
    const d = domainOf(draft.url);
    const white = (req.domain_whitelist ?? []).map((x) => x.toLowerCase());
    const black = (req.domain_blacklist ?? []).map((x) => x.toLowerCase());
    if (d && black.some((b) => d === b || d.endsWith(`.${b}`)))
      out.push(v("Domain blocked", `${d} is on this subreddit's blocked domain list.`, draft.url));
    if (d && white.length && !white.some((w) => d === w || d.endsWith(`.${w}`)))
      out.push(v("Domain not allowed", `Only these domains are allowed: ${white.join(", ")}.`, draft.url));
  }
  return out;
}
