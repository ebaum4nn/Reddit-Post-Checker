import type { PostRequirements, Rule, SubredditContext } from "./types";

const TTL_MS = 24 * 60 * 60 * 1000;

interface Cached {
  at: number;
  ctx: SubredditContext;
}

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { credentials: "include", headers: { Accept: "application/json" } });
    if (res.status === 403 || res.status === 404) return null;
    if (res.status === 429) throw new Error("Reddit rate limit hit (429). Try again in a minute.");
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof Error && e.message.startsWith("Reddit rate limit")) throw e;
    return null;
  }
}

export function normalizeRules(raw: unknown): Rule[] {
  const rules = (raw as { rules?: Record<string, unknown>[] } | null)?.rules ?? [];
  return rules.map((r) => ({
    short_name: String(r.short_name ?? ""),
    description: String(r.description ?? ""),
    violation_reason: String(r.violation_reason ?? r.short_name ?? ""),
  }));
}

export async function loadSubreddit(name: string): Promise<SubredditContext> {
  const key = `sub:${name.toLowerCase()}`;
  const stored = (await chrome.storage.session.get(key))[key] as Cached | undefined;
  if (stored && Date.now() - stored.at < TTL_MS) return stored.ctx;

  const base = `https://www.reddit.com/r/${encodeURIComponent(name)}`;
  const [rulesJson, about, reqs, wiki] = await Promise.all([
    getJson<unknown>(`${base}/about/rules.json`),
    getJson<{ data?: { description?: string; submit_text?: string; over18?: boolean } }>(`${base}/about.json`),
    getJson<PostRequirements>(`https://www.reddit.com/api/v1/${encodeURIComponent(name)}/post_requirements.json`),
    getJson<{ data?: { content_md?: string } }>(`${base}/wiki/rules.json`),
  ]);

  if (!rulesJson && !about) {
    throw new Error(`Couldn't read r/${name}. It may be private, banned, or misspelled.`);
  }

  const ctx: SubredditContext = {
    name,
    description: about?.data?.description ?? "",
    submitText: about?.data?.submit_text ?? "",
    over18: about?.data?.over18 ?? undefined,
    rules: normalizeRules(rulesJson),
    requirements: reqs,
    wikiRules: wiki?.data?.content_md ?? null,
  };
  await chrome.storage.session.set({ [key]: { at: Date.now(), ctx } satisfies Cached });
  return ctx;
}
