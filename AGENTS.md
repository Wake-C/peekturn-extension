# AGENTS.md — Peekturn for YouTube

`Wake-C/peekturn-extension` ("Peekturn for YouTube", private repo, Apache-2.0) is the Chrome/Brave Manifest V3 desktop companion to `Wake-C/peekturn` (Android). It runs as pure ES modules with zero runtime npm dependencies and no build step.

## Documentation Map

Read the relevant single-source-of-truth doc before making changes:

- **[CONTEXT.md](./CONTEXT.md)** — Canonical domain glossary (use these exact terms in prose, UI copy, and code reviews).
- **[DESIGN.md](./DESIGN.md)** — Visual system, Crystal Liquid Glass / Focus Dark rules, `#0066DC` cobalt tokens, Cat 2 pale cream layered paper cat icon spec (`#F6EDD2` median), Phosphor Regular+Fill icon contract, and single-pass zero-scroll Lookup Popover spec.
- **[docs/adr/](./docs/adr/)** — Architecture Decision Records:
  - [0001 — Visual and Icon Parity with Peekturn Android](./docs/adr/0001-visual-and-icon-parity-with-peekturn-android.md)
  - [0002 — Single-Pass Dynamic Lookup Popover](./docs/adr/0002-single-pass-dynamic-lookup-popover.md)
  - [0003 — BYOK Adapter, Internal Prompts, and Disable-Thinking Default](./docs/adr/0003-byok-adapter-and-disable-thinking-default.md)
  - [0004 — MAIN-World Caption Bridge and Trusted-Context Storage](./docs/adr/0004-main-world-caption-bridge-and-trusted-storage.md)
  - [0005 — Zero-Config Free Dictionaries and Tiered Pronunciation](./docs/adr/0005-zero-config-dictionaries-and-tiered-pronunciation.md)
- **[docs/privacy.html](./docs/privacy.html)** — Published privacy commitments; update whenever data handling or network origins change.

## Verification & Packaging Commands

Use Node.js 22+:

```sh
npm run check     # node --check on core ESM modules
npm test          # node --test test/*.test.js
npm run package   # build dist/peekturn-extension-<version>.zip (checks manifest/package version sync)
```

Load the repo root directly in `chrome://extensions` (**Load unpacked**) for manual testing.

## Architecture & Module Map

| Layer | Files | Responsibility |
| --- | --- | --- |
| **MAIN-World Caption Bridge** | `src/youtube-main.js` | Runs on `https://www.youtube.com/*` (`world: "MAIN"`, `document_start`). Observes `/api/timedtext` via `PerformanceObserver`, acquires English cues respecting YouTube CC state, and emits normalized cues via `peekturn:captions`. Never persists signed URLs. |
| **Watch Page UI (Isolated)** | `src/content.js`, `src/watch.js`, `src/watch.css`, `src/watch-page.css`, `src/tokens.css`, `src/icons.js` | Mounts Shadow DOM Caption Overlay, Transcript panel, Focus Mode layout, and dynamic Lookup Popover. Communicates only via `chrome.runtime.sendMessage` and `peekturn:*` DOM events. |
| **Service Worker** | `src/background.js` | Locks `chrome.storage.local` to `TRUSTED_CONTEXTS`, validates `senderKind()` (`options`, `popup`, `youtube`), routes `explain` (BYOK AI vs Free Dictionary), `merge`, `speak`, and broadcasts `view:changed` / `settings:changed` to YouTube tabs. |
| **BYOK Model & Settings** | `src/model.js`, `src/providers.js`, `src/prompts.js`, `src/settings.js` | Universal OpenAI-compatible client (OpenAI, Gemini, DeepSeek, OpenRouter, Custom HTTP/HTTPS), internal prompts, strict JSON schema validation, `disableThinking` defaults + HTTP 400 retry. |
| **Captions & Merge Cache** | `src/captions.js`, `src/merge-cache.js` | Cue normalization, windowing (80 cues / 8000 chars), local hard group limits (1000 ms gap, 12 s duration, 30 words), and hash-only LRU cache (30-day TTL, 256 entries / 1 MiB). |
| **Dictionaries & Speech** | `src/dictionary.js`, `src/speech.js`, `src/data/ecdict-compact.json`, `scripts/build-ecdict.py` | Free English lookups (`api.dictionaryapi.dev`, 500-entry cache), offline Chinese ECDICT (~32k words, MIT), Wiktionary audio fetch + ranked `chrome.tts` with novelty-voice filtering. |
| **Extension Pages** | `popup.html`, `src/popup.js`, `src/popup.css`, `options.html`, `src/options.js`, `src/options.css` | Toolbar Popup (watching layout & quick switches) and Settings Page (BYOK AI provider & reading preferences). |

## Non-Negotiable Invariants

1. **Storage & Credential Isolation**: Keep `chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })`. Never leak `apiKey` via `publicSettings()` or to content scripts/page DOM. Keep YouTube tab `view:set` restricted to `enabled` and `captions`.
2. **Chrome Web Store Compliance**: Keep `manifest.json` minimal (`permissions: ["storage", "tts"]`, fixed `host_permissions` only for YouTube and `api.dictionaryapi.dev`, on-demand `optional_host_permissions` for BYOK providers), zero remote executable code, and zero telemetry.
3. **YouTube CC Respect**: Never force YouTube's CC toggle on when the user starts with CC off; keep signed `/api/timedtext` URLs strictly in `MAIN`-world memory.
4. **AI Compatibility & Options Hygiene**: Keep the built-in SP-7 prompts in `src/prompts.js` as defaults; only expose custom prompt overrides (`customPromptEn`, `customPromptZh`) inside the collapsed-by-default Advanced section in Options, never leaking them via `publicSettings()`. Keep `disableThinking: true` by default — including `thinking: { type: "disabled" }` for Custom/proxy endpoints — with the single HTTP 400 fallback retry. Bump `POLICY` in `src/merge-cache.js` if merge prompt or partition ceilings change.
5. **Visual, Icon & Popover Contracts**: Follow [DESIGN.md](./DESIGN.md) strictly — Cat 2 pale cream layered paper cat icon (`#F6EDD2` median), Phosphor Regular+Fill (MIT) UI icons (no hand-coded SVG paths, no 20%-alpha duotone, no Lucide regressions), high-readability Crystal Liquid Glass / Focus Dark with `#0066DC` cobalt (WCAG AA `>= 4.5:1`), and single-pass dynamically sized zero-scroll Lookup Popover.
6. **Commercial-Safe Licensing & Packaging**: Bundled assets must use commercial-safe permissive licenses (MIT, ISC, Apache-2.0) with attribution in `NOTICE` and `licenses/`. Keep `manifest.json` and `package.json` versions identical and ensure any new runtime files are included in `scripts/package.mjs`'s allowlist.
