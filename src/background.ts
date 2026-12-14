import { precheck } from "./precheck";
import { buildUserPrompt, parseVerdict, SYSTEM_PROMPT, TOOL_NAME, VERDICT_TOOL } from "./prompt";
import { loadProfile } from "./profile";
import { loadSubreddit } from "./rules";
import { DEFAULT_SETTINGS, type Draft, type Request, type Response, type Settings } from "./types";

async function getSettings(): Promise<Settings> {
  const s = await chrome.storage.local.get(DEFAULT_SETTINGS as unknown as Record<string, unknown>);
  return s as unknown as Settings;
}

async function callClaude(settings: Settings, body: Record<string, unknown>) {
  if (!settings.apiKey) throw new Error("No API key set. Open the extension options and paste your Anthropic key.");
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": settings.apiKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify({ model: settings.model, ...body }),
  });
  if (res.status === 401) throw new Error("Anthropic rejected the API key (401).");
  if (res.status === 429) throw new Error("Anthropic rate limit hit (429). Try again shortly.");
  if (!res.ok) throw new Error(`Anthropic API error ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function hash(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function check(draft: Draft): Promise<Response> {
  const settings = await getSettings();
  const sub = await loadSubreddit(draft.subreddit);
  const pre = precheck(draft, sub.requirements);
  const profile = await loadProfile(draft);

  const cacheKey = `verdict:${await hash(JSON.stringify([draft, settings.model, settings.strictness, profile]))}`;
  const cached = (await chrome.storage.session.get(cacheKey))[cacheKey];
  if (cached) return { ok: true, verdict: cached, precheck: pre, model: settings.model, profile };

  const data = await callClaude(settings, {
    max_tokens: 1500,
    temperature: 0,
    system: SYSTEM_PROMPT,
    tools: [VERDICT_TOOL],
    tool_choice: { type: "tool", name: TOOL_NAME },
    messages: [{ role: "user", content: buildUserPrompt(draft, sub, settings.strictness, profile) }],
  });
  const verdict = parseVerdict(data.content);
  if (pre.length) {
    verdict.overall = "fail";
    if (verdict.score !== undefined) verdict.score = Math.min(verdict.score, 39);
  }
  await chrome.storage.session.set({ [cacheKey]: verdict });
  return { ok: true, verdict, precheck: pre, model: settings.model, profile };
}

async function testKey(): Promise<Response> {
  const settings = await getSettings();
  await callClaude(settings, { max_tokens: 8, messages: [{ role: "user", content: "ping" }] });
  return { ok: true, verdict: { overall: "pass", violations: [], missing_info: [] }, precheck: [], model: settings.model };
}

chrome.runtime.onMessage.addListener((msg: Request, _sender, sendResponse) => {
  const job = msg.type === "check" ? check(msg.draft) : testKey();
  job.then(sendResponse).catch((e: unknown) =>
    sendResponse({ ok: false, error: e instanceof Error ? e.message : String(e) } satisfies Response),
  );
  return true; // keep channel open for async response
});
