export type PostType = "text" | "link" | "media" | "unknown";

export interface Draft {
  subreddit: string;
  title: string;
  body: string;
  flair: string;
  postType: PostType;
  url: string;
  /** NSFW tag state in the composer; null when the toggle couldn't be found. */
  nsfw: boolean | null;
}

export interface Rule {
  short_name: string;
  description: string;
  violation_reason: string;
}

/** Subset of /api/v1/<sub>/post_requirements.json that we use. */
export interface PostRequirements {
  title_text_max_length?: number | null;
  title_text_min_length?: number | null;
  title_required_strings?: string[];
  title_blacklisted_strings?: string[];
  body_blacklisted_strings?: string[];
  body_required_strings?: string[];
  is_flair_required?: boolean;
  body_restriction_policy?: "required" | "notAllowed" | "none";
  link_restriction_policy?: "required" | "notAllowed" | "none";
  domain_whitelist?: string[];
  domain_blacklist?: string[];
  guidelines_text?: string | null;
}

export interface SubredditContext {
  name: string;
  description: string;
  submitText: string;
  /** Subreddit is marked 18+. */
  over18?: boolean;
  rules: Rule[];
  requirements: PostRequirements | null;
  wikiRules: string | null;
}

export type Severity = "info" | "warn" | "fail";

export interface Violation {
  rule: string;
  severity: Severity;
  quote_from_draft: string;
  explanation: string;
  suggested_fix: string;
}

export interface Verdict {
  overall: "pass" | "warn" | "fail";
  /** 0-100 likelihood the post survives moderation, based on the rules provided. */
  score?: number;
  violations: Violation[];
  missing_info: string[];
}

export interface UserProfile {
  name: string;
  createdUtc: number;
  totalKarma: number;
  linkKarma: number;
  commentKarma: number;
  verifiedEmail: boolean;
  /** Counts are from the newest 100 posts / 100 comments only. */
  recentPosts: number;
  recentComments: number;
  postsInSub: number;
  commentsInSub: number;
  subActivityPct: number;
  linkPostPct: number;
  sameDomainPosts: number;
  removedRecentPosts: number;
}

export type Request =
  | { type: "check"; draft: Draft }
  | { type: "testKey" };

export type Response =
  | { ok: true; verdict: Verdict; precheck: Violation[]; model: string; profile?: UserProfile | null }
  | { ok: false; error: string };

export interface Settings {
  apiKey: string;
  model: string;
  strictness: "lenient" | "normal" | "strict";
}

export const DEFAULT_SETTINGS: Settings = {
  apiKey: "",
  model: "claude-haiku-4-5-20251001",
  strictness: "normal",
};
