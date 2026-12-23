<div align="center">
  <img src="icons/icon128.png" width="76" height="76" alt="Peekturn icon">
  <h1>Peekturn for YouTube</h1>
  <p>Read complete English sentences on YouTube, with instant lookups in context.</p>
  <p><a href="README.md">中文</a> · <strong>English</strong> · <a href="https://wake-c.github.io/projects/peekturn-extension/">Project Page</a></p>
  <p><code>v0.3.3</code> · Chrome / Brave Manifest V3 · Zero-Build ES Modules · Apache-2.0</p>
</div>

<p align="center">
  <img src="docs/images/en-youtube-lookup.png" width="880" alt="Peekturn for YouTube showing merged English captions, interactive transcript, and an English contextual lookup popover">
</p>

## Why Peekturn

YouTube auto-generated English captions break sentences into short, choppy fragments. Stopping to look up an idiom in another tab breaks your focus.

**Peekturn for YouTube** is the desktop Chrome and Brave companion in the **Peekturn** family (alongside [Peekturn for Android](https://github.com/Wake-C/peekturn)). It merges raw cues into complete sentences, opens a single-pass, zero-scroll lookup popover beside the clicked word, and works out of the box with zero-config free dictionaries or optional BYOK AI.

The interface follows Peekturn's Crystal Liquid Glass (light) and Focus Dark (pure black) visual system with `#0066DC` cobalt accents, the Cat 2 pale-cream layered paper cat icon, and Phosphor Icons (Regular + Fill) for high contrast over any video frame.

## Screenshots

<table>
  <tr>
    <th align="center">Toolbar Popup</th>
    <th align="center">Settings Page</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/en-popup.png" width="280" alt="Peekturn toolbar popup with English explanation language selected and Free Dictionary active"></td>
    <td align="center"><img src="docs/images/en-options.png" width="460" alt="Peekturn settings page configured for DeepSeek BYOK AI with English explanation language"></td>
  </tr>
</table>

<sub>Captured from live v0.3.3 HTML / CSS / JS. Controls use concise English labels, and explanation output can be switched between <code>English</code> and <code>简体中文</code> in both the popup and settings page.</sub>

## Features

- **Zero-config Free Dictionary Mode:** Works immediately without an account or API key. English lookups query [Free Dictionary API](https://dictionaryapi.dev/) (Wiktionary CC BY-SA, cached up to 500 entries). Simplified Chinese lookups run **100% offline** from a compact bundled [ECDICT](https://github.com/skywind3000/ECDICT) dataset (~32k ranked words, MIT) with lemmatization fallback.
- **Optional BYOK AI Mode:** Connect any OpenAI-compatible provider using built-in presets for **OpenAI**, **Gemini**, **DeepSeek**, **OpenRouter**, or **Custom** HTTP/HTTPS endpoints.
  - **Sentence merging:** Combines consecutive raw cues at sentence boundaries without rewriting source text (strict ceilings: `≤ 1s` gap, `≤ 12s` duration, `≤ 30` words). Partitions are cached locally by hash and reused on repeat visits. Raw cues stay visible whenever merging is pending or unavailable.
  - **Contextual lookup:** Clicking any word inside a fixed expression or idiom explains the whole headword, pairing a concise core meaning with a left-accented Context Strip, two examples, and synonyms/antonyms.
  - **Single-pass zero-scroll popover:** Sizes dynamically to its content without internal scrollbars and repositions cleanly away from window edges.
  - **Fast defaults:** Thinking/reasoning mode is disabled by default (`disableThinking: true`) with a single automatic HTTP 400 fallback retry for endpoints that reject extra parameters.
- **Tiered pronunciation and playback sync:** Isolated English words try public Wiktionary audio first, then fall back seamlessly to ranked `chrome.tts` voices (filtering out novelty system voices). Examples and multi-word phrases use `chrome.tts` directly. Supports `US` and `UK` accents plus optional auto-pronounce. Looking up a word pauses playback; clicking outside resumes only if Peekturn interrupted playback, while the close button keeps it paused. Use **Replay** or **Resume** directly on the card.
- **Interactive transcript and Focus Mode:**
  - Place the transcript **Right**, **Below**, or **Hidden**. The active cue stays anchored on the third visible row with two lines above for review. Timestamps seek playback, manual scrolling pauses follow briefly, and one click copies the full transcript without timestamps.
  - Toggle Focus Mode from the player bar icon or the toolbar popup's **Focus mode** switch. Choose light or dark backgrounds, with optional comments preserved in YouTube's native theme.
- **Respects native CC state:** Never forces YouTube captions on when the user starts with CC turned off.

## Install

### Option 1: Release archive (recommended)

1. Download `peekturn-extension-0.3.3.zip` from [GitHub Releases](https://github.com/Wake-C/peekturn-extension/releases/latest) and extract it.
2. Open `chrome://extensions` in Chrome or Brave and turn on **Developer mode**.
3. Click **Load unpacked** and select the extracted folder that contains `manifest.json`.

### Option 2: Load from source

Clone this repository and load the repo root directly via **Load unpacked**. The extension uses pure ES modules with **zero runtime dependencies and no build step**.

## Configure optional AI (BYOK)

Peekturn defaults to **Free Dictionary Mode**. To enable sentence merging and contextual AI explanations:

1. Click the **Peekturn** icon in the toolbar and open **Settings** (or click **Set up AI** in the status bar).
2. Under **AI Provider**, choose a preset (**OpenAI**, **Gemini**, **DeepSeek**, **OpenRouter**, or **Custom**), then enter a **Model** and **API key**. Expand **Endpoint & reasoning** for custom URLs or to adjust thinking mode.
3. Click **Save settings** and approve the browser host permission prompt if shown.
4. Click **Test connection** to verify a valid structured response, then open any YouTube video with English captions.

Provider fees and data handling follow the service you choose.

## Privacy and permissions

- **Trusted-context credential isolation:** `chrome.storage.local` is locked to `TRUSTED_CONTEXTS`. Your API key is never exposed to web pages or content scripts, and signed `/api/timedtext` URLs stay strictly in `MAIN`-world memory.
- **Minimal manifest permissions:** Fixed host permissions cover only `https://www.youtube.com/*` and `https://api.dictionaryapi.dev/*`. BYOK provider hosts are requested on demand via `optional_host_permissions`.
- **Hash-only merge cache and zero telemetry:** The merge cache stores only cryptographic fingerprints, cue boundaries, and timestamps (30-day TTL, 256 entries / 1 MiB LRU). The extension sends no application telemetry.
- **Network behavior:** Free English lookups send only the clicked word; offline ECDICT lookups make zero network requests. When BYOK AI is enabled, lookups send the clicked word, nearby captions, video title, and timestamp to your configured provider, and sentence merging sends caption segments. See [docs/privacy.html](docs/privacy.html) for full details.

The extension requires English captions on the video and depends on YouTube's internal caption APIs, which may change. It does not bypass access restrictions.

## Development and docs

No build step is required to load the extension. Node.js 22+ is recommended for checks and packaging:

```sh
npm run check     # syntax check core ESM modules (node --check)
npm test          # run unit and integration tests (node --test)
npm run package   # verify version sync and build dist/peekturn-extension-0.3.3.zip
```

Reference docs: [CONTEXT.md](CONTEXT.md) (domain glossary) · [DESIGN.md](DESIGN.md) (visual and icon contract) · [docs/adr/](docs/adr/) (architecture decision records).

## License and attributions

- Project code is licensed under the [Apache License 2.0](LICENSE).
- Interface icons use [Phosphor Icons](https://phosphoricons.com/) (MIT License); see [licenses/LICENSE-Phosphor.txt](licenses/LICENSE-Phosphor.txt).
- Offline Chinese dictionary data derives from [ECDICT](https://github.com/skywind3000/ECDICT) (MIT License); see [licenses/LICENSE-ECDICT.txt](licenses/LICENSE-ECDICT.txt).
- Free English definitions and selected word audio come from [Free Dictionary API](https://dictionaryapi.dev/) (derived from Wiktionary, CC BY-SA 3.0 / 4.0).

See [NOTICE](NOTICE) for full provenance and trademark notices.
