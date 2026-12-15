import { describe, expect, it } from "vitest";
import { precheck } from "../src/precheck";
import { buildUserPrompt, parseVerdict } from "../src/prompt";
import { looksEncoded } from "../src/selectors";
import type { Draft, PostRequirements } from "../src/types";

const draft: Draft = { subreddit: "test", title: "Hello", body: "body text", flair: "", postType: "text", url: "", nsfw: null };

describe("precheck", () => {
  it("returns nothing without requirements", () => {
    expect(precheck(draft, null)).toEqual([]);
  });

  it("flags short titles, missing flair and banned body text", () => {
    const req: PostRequirements = {
      title_text_min_length: 20,
      is_flair_required: true,
      body_blacklisted_strings: ["BODY"],
    };
    const rules = precheck(draft, req).map((v) => v.rule);
    expect(rules).toEqual(expect.arrayContaining(["Title length", "Flair", "Banned body text"]));
  });

  it("enforces domain lists on link posts", () => {
    const link: Draft = { ...draft, postType: "link", url: "https://www.spam.example.com/x", body: "" };
    const out = precheck(link, { domain_blacklist: ["example.com"] });
    expect(out.map((v) => v.rule)).toContain("Domain blocked");
  });

  it("tolerates null lists from Reddit", () => {
    const req = { title_blacklisted_strings: null, body_blacklisted_strings: null, title_required_strings: null } as unknown as PostRequirements;
    expect(precheck(draft, req)).toEqual([]);
  });

  it("passes a compliant draft", () => {
    expect(precheck({ ...draft, flair: "Discussion" }, { is_flair_required: true, title_text_max_length: 300 })).toEqual([]);
  });
});

describe("looksEncoded", () => {
  it("catches long token-like strings", () => {
    expect(looksEncoded("03AFcWeA5xY_-9".repeat(180))).toBe(true);
    expect(looksEncoded("dGVzdCBib2R5IDEyMw+/".repeat(20) + "==")).toBe(true);
  });

  it("leaves real drafts alone", () => {
    expect(looksEncoded("")).toBe(false);
    expect(looksEncoded("test body 123")).toBe(false);
    expect(looksEncoded("A long post with ordinary words. ".repeat(100))).toBe(false);
    expect(looksEncoded(`https://example.com/search?q=${"a".repeat(300)}`)).toBe(false);
  });
});

describe("prompt", () => {
  it("includes rules and draft in the user prompt", () => {
    const p = buildUserPrompt(
      draft,
      { name: "test", description: "", submitText: "", rules: [{ short_name: "No spam", description: "d", violation_reason: "" }], requirements: null, wikiRules: null },
      "normal",
    );
    expect(p).toContain("No spam");
    expect(p).toContain("<title>Hello</title>");
  });

  it("parses a tool_use verdict and rejects missing ones", () => {
    const v = parseVerdict([{ type: "tool_use", name: "report_verdict", input: { overall: "pass", violations: [], missing_info: [] } }]);
    expect(v.overall).toBe("pass");
    expect(() => parseVerdict([{ type: "text" }])).toThrow();
  });
});
