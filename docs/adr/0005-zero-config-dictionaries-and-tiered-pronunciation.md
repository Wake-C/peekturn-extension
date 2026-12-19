---
status: accepted
---

# Zero-Config Free Dictionaries and Tiered Pronunciation

New users should get immediate value on YouTube without creating an account or buying an API key, while keeping all bundled assets commercial-safe for the Peekturn ecosystem. In Free Dictionary Mode, English lookups query the public Free Dictionary API (`https://api.dictionaryapi.dev/`, Wiktionary CC BY-SA, cached up to 500 entries) and Simplified Chinese lookups run 100% offline against a compact bundled MIT ECDICT dataset (`src/data/ecdict-compact.json`, ~32k ranked words) with lemmatization fallback. For pronunciation (`src/speech.js`), single English words first fetch public Wiktionary audio (`api.dictionaryapi.dev` / `upload.wikimedia.org`) in the service worker as a size-capped data URL for Web Audio / HTMLAudio playback, falling back seamlessly to `chrome.tts` with natural voice ranking that filters out novelty system voices.

## Considered Options

- **Require a BYOK API key before any word lookup works**: Eliminates dictionary code and bundled data, but creates high first-run friction and blocks Chrome Web Store reviewers from testing lookups cleanly.
- **Use `chrome.tts` exclusively for all words and sentences**: Simpler playback path, but system TTS voices vary wildly across OSes and often sound robotic on isolated headwords.

## Consequences

- `manifest.json` keeps fixed `host_permissions` minimal (`https://www.youtube.com/*` and `https://api.dictionaryapi.dev/*`) plus `tts` and `storage`.
- `src/data/ecdict-compact.json` is reproducibly built from a pinned ECDICT revision via `scripts/build-ecdict.py` and ships with `licenses/LICENSE-ECDICT.txt` (MIT).
- Example sentences and multi-word phrases always go directly to ranked `chrome.tts` so audio playback remains instant and predictable.
