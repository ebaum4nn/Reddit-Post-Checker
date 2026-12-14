import type { Draft, UserProfile } from "./types";

const TTL_MS = 10 * 60 * 1000;

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { credentials: "include", headers: { Accept: "application/json" } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

interface Listing {
  data?: { children?: { data: Record<string, unknown> }[] };
}

const items = (l: Listing | null) => l?.data?.children?.map((c) => c.data) ?? [];

function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

export function ageLabel(createdUtc: number, now = Date.now()): string {
  const days = Math.max(0, Math.floor((now / 1000 - createdUtc) / 86400));
  if (days < 60) return `${days} days`;
  const months = Math.floor(days / 30.4);
  return months < 24 ? `${months} months` : `${(months / 12).toFixed(1)} years`;
}

/** Stats about the logged-in poster. Returns null if not logged in or Reddit blocks the lookups. */
export async function loadProfile(draft: Draft): Promise<UserProfile | null> {
  const me = await getJson<{ data?: { name?: string } }>("https://www.reddit.com/api/me.json");
  const name = me?.data?.name;
  if (!name) return null;

  const sub = draft.subreddit.toLowerCase();
  const cacheKey = `profile:${name}:${sub}:${domainOf(draft.url)}`;
  const stored = (await chrome.storage.session.get(cacheKey))[cacheKey] as { at: number; p: UserProfile } | undefined;
  if (stored && Date.now() - stored.at < TTL_MS) return stored.p;

  const base = `https://www.reddit.com/user/${encodeURIComponent(name)}`;
  const [about, posts, comments] = await Promise.all([
    getJson<{ data?: Record<string, unknown> }>(`${base}/about.json`),
    getJson<Listing>(`${base}/submitted.json?limit=100`),
    getJson<Listing>(`${base}/comments.json?limit=100`),
  ]);
  const a = about?.data ?? {};
  const postList = items(posts);
  const commentList = items(comments);
  const inSub = (x: Record<string, unknown>) => String(x.subreddit ?? "").toLowerCase() === sub;
  const draftDomain = domainOf(draft.url);
  const activity = postList.length + commentList.length;
  const subActivity = postList.filter(inSub).length + commentList.filter(inSub).length;

  const profile: UserProfile = {
    name,
    createdUtc: Number(a.created_utc ?? 0),
    totalKarma: Number(a.total_karma ?? 0),
    linkKarma: Number(a.link_karma ?? 0),
    commentKarma: Number(a.comment_karma ?? 0),
    verifiedEmail: Boolean(a.has_verified_email),
    recentPosts: postList.length,
    recentComments: commentList.length,
    postsInSub: postList.filter(inSub).length,
    commentsInSub: commentList.filter(inSub).length,
    subActivityPct: activity ? Math.round((subActivity / activity) * 100) : 0,
    linkPostPct: postList.length ? Math.round((postList.filter((p) => !p.is_self).length / postList.length) * 100) : 0,
    sameDomainPosts: draftDomain ? postList.filter((p) => domainOf(String(p.url ?? "")) === draftDomain).length : 0,
    removedRecentPosts: postList.filter((p) => p.removed_by_category).length,
  };
  await chrome.storage.session.set({ [cacheKey]: { at: Date.now(), p: profile } });
  return profile;
}

export function describeProfile(p: UserProfile, sub: string): string {
  return [
    `u/${p.name}; account age ${ageLabel(p.createdUtc)}; verified email: ${p.verifiedEmail ? "yes" : "no"}`,
    `karma: ${p.totalKarma} total (${p.linkKarma} post, ${p.commentKarma} comment)`,
    `last ${p.recentPosts} posts and ${p.recentComments} comments: ${p.postsInSub} posts and ${p.commentsInSub} comments in r/${sub} (${p.subActivityPct}% of activity there)`,
    `${p.linkPostPct}% of recent posts are links; ${p.sameDomainPosts} earlier posts to the same domain as this draft`,
    `${p.removedRecentPosts} of the recent posts show as removed`,
  ].join("\n");
}
