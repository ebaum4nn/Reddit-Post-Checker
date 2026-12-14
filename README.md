# Reddit Post Checker

A Chrome extension (Manifest V3) that checks a Reddit draft against the target subreddit's rules before you post it. It returns a pass / warn / fail verdict, a 0-100 compliance score, the text that triggers each problem and a suggested fix.

> **Status: prototype.** The rule logic has unit tests, but reading the draft from Reddit's post composer has not been verified on a live submit page. Expect to adjust [`src/selectors.ts`](src/selectors.ts).

## How it works

1. On a `/submit` page, click **Check rules**.
2. The extension reads the draft: title, body, flair, link and NSFW toggle.
3. It fetches the subreddit's rules, posting requirements and rules wiki from Reddit.
4. **Deterministic checks** run first, with no model: title length, required and banned strings, required flair, body and link restrictions, allowed and blocked domains. Any failure forces a `fail` and caps the score at 39.
5. If you are logged in, it summarizes your account (age, karma, activity in that subreddit, recent removals).
6. **Claude** judges the draft against the written rules and that summary, answering through a forced tool call so the result is structured.

## Setup

You need Node.js, Chrome 120 or later and your own [Anthropic API key](https://console.anthropic.com/). API usage is billed to your account.

```bash
npm install
npm run build
```

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select the `dist/` folder.
3. Open the extension's options, paste your key and click **Save & test key**.

After a rebuild, reload the extension and refresh any open Reddit tabs.

## Development

```bash
npm test           # unit tests (Vitest)
npm run typecheck  # tsc --noEmit
npm run watch      # rebuild on change
```

| File | Role |
|---|---|
| `src/content.ts` | Button and results panel |
| `src/selectors.ts` | All Reddit DOM scraping, kept in one place |
| `src/background.ts` | Service worker: orchestration, API call, verdict cache |
| `src/rules.ts` | Fetches and caches subreddit rules |
| `src/precheck.ts` | Deterministic rule checks |
| `src/profile.ts` | Poster account stats |
| `src/prompt.ts` | Prompt, verdict schema and parsing |

## Privacy and security

- There is no backend. Requests go from your browser to Reddit and to Anthropic.
- When you run a check, Anthropic receives your draft, the subreddit's rules and, if you are logged in, your Reddit username and account statistics.
- Reddit requests use your existing login session.
- Your API key is stored unencrypted in `chrome.storage.local`. Use a key with a spend limit.

## Limitations

- A pass is not a guarantee. AutoModerator configs and unwritten moderator norms are not public.
- Account statistics cover only the newest 100 posts and 100 comments.
- Images and video are not analyzed.
- It depends on Reddit endpoints and page structure that can change without notice.
- Old Reddit is untested.

This project is not affiliated with or endorsed by Reddit or Anthropic.

## License

[MIT](LICENSE)
