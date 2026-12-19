---
status: accepted
---

# MAIN-World Caption Bridge and Trusted-Context Storage Isolation

YouTube attaches short-lived verification parameters to `/api/timedtext` requests made by its own player, while the extension's API keys live in `chrome.storage.local` and must never be exposed to web pages or content scripts. We split runtime responsibilities into three boundaries: a `MAIN`-world script (`src/youtube-main.js`) that observes native caption requests and passes only normalized `{ id, startMs, endMs, text }` cues over DOM events (never persisting signed URLs), an isolated-world UI script (`src/content.js` → `src/watch.js`) rendering inside Shadow DOM, and a Manifest V3 service worker (`src/background.js`) that locks `chrome.storage.local` to `TRUSTED_CONTEXTS` and validates `senderKind()` on every message.

## Considered Options

- **Single isolated content script reading storage and fetching captions directly**: Simpler architecture, but cannot reliably obtain YouTube's player-verified timedtext requests and would expose stored API keys to the YouTube tab's security boundary.
- **Force YouTube CC on unconditionally to trigger native caption loads**: Guarantees a `/api/timedtext` request, but hijacks the user's YouTube CC toggle.

## Consequences

- Content scripts on YouTube tabs can never read `apiKey` and can only mutate `enabled` (Focus Mode) and `captions` via `view:set`; all other view and AI settings changes require `popup.html` or `options.html`.
- When YouTube CC starts off, `src/youtube-main.js` tries non-intrusive sources first (recorded native → InnerTube `get_transcript` → direct `baseUrl`) and, if a player probe is required, marks `peekturnCaptionProbe` and restores CC back to off afterward.
- `src/merge-cache.js` stores only SHA-256 fingerprints and integer `endCueIds` boundaries (never raw caption text or credentials) with a 30-day TTL and 1 MiB / 256-entry LRU cap.
