<div align="center">
  <img src="icons/icon128.png" width="84" height="84" alt="Peekturn">
  <h1>Peekturn for YouTube</h1>
  <p><strong>YouTube English caption merging, synced transcripts, and click-to-explain lookups for Chrome and Brave</strong></p>
  <p><a href="README.md">中文</a> · English · <a href="https://wake-c.github.io/projects/peekturn-extension/">Project Page</a></p>
  <p>
    <img src="https://img.shields.io/badge/version-0.3.3-0066DC?style=flat-square" alt="version 0.3.3">
    <img src="https://img.shields.io/badge/platform-Chrome%20%7C%20Brave-1F2937?style=flat-square" alt="Chrome and Brave">
    <img src="https://img.shields.io/badge/Manifest-V3-334155?style=flat-square" alt="Manifest V3">
    <img src="https://img.shields.io/badge/license-Apache--2.0-2E7D32?style=flat-square" alt="Apache-2.0">
  </p>
</div>

<p align="center">
  <img src="docs/images/en-youtube-lookup.png" width="880" alt="Peekturn for YouTube merged English captions, interactive transcript, and English contextual lookup popover">
</p>

## Features

- **Free dictionaries**: Query Wiktionary for English or bundled ECDICT offline for Chinese without keys.
- **Sentence merging**: Optional AI groups raw cues into sentences without altering text, cached locally.
- **Contextual lookup**: Click any word or idiom for meaning, context note, examples, and relations.
- **Tiered pronunciation**: Play Wiktionary audio for words; fall back to ranked Chrome TTS voices.
- **Synced transcript**: Anchor active cue on row three; seek by timestamp or copy text.
- **Focus mode**: Hide page chrome with light/dark themes, optional comments, and pause sync.

## Quick Start

1. Download `peekturn-extension-0.3.3.zip` from [GitHub Releases](https://github.com/Wake-C/peekturn-extension/releases/latest) and extract it.
2. Open `chrome://extensions` in Chrome or Brave and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder that contains `manifest.json`.

You can also clone this repository and load it directly; there are no runtime dependencies or build steps. Videos need English captions, and the extension leaves YouTube's CC toggle off if you started with it off.

## Screenshots

<table>
  <tr>
    <th align="center">Toolbar Popup</th>
    <th align="center">Settings Page</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/images/en-popup.png" width="260" alt="Peekturn toolbar popup with English explanation language selected"></td>
    <td align="center"><img src="docs/images/en-options.png" width="440" alt="Peekturn settings page configured for DeepSeek with English explanation language"></td>
  </tr>
</table>

<sub>Rendered from live v0.3.3 code. Control labels are in English; explanation output can be switched between <code>English</code> and <code>简体中文</code> in the popup and settings page.</sub>

<details>
<summary><strong>Optional AI Setup (BYOK)</strong></summary>

Without an API key, Peekturn runs in Free Dictionary mode. To enable sentence merging and contextual AI explanations:

1. Click the Peekturn toolbar icon and open **Settings** (or **Set up AI**).
2. Under **AI Provider**, pick **OpenAI**, **Gemini**, **DeepSeek**, **OpenRouter**, or **Custom**, then enter a **Model** and **API key**. Expand **Endpoint & reasoning** for custom URLs or reasoning settings.
3. Click **Save settings** and approve the host permission prompt if shown.
4. Click **Test connection** to verify a valid structured response.

Thinking mode defaults to off (`disableThinking: true`) for lower latency, with one automatic retry without optional parameters on HTTP 400. Provider billing and data handling follow the service you choose.

</details>

<details>
<summary><strong>Details and Limits</strong></summary>

- **Lookup popover**: Clicking a word inside an idiom or phrasal verb expands to the full expression. Height fits content dynamically with no internal scrollbars and shifts away from window edges.
- **Playback sync**: Opening a lookup pauses the video. Clicking outside resumes only if Peekturn paused it; the close button keeps it paused. Use **Replay** or **Resume** on the card.
- **Merge ceilings**: Preserves original caption text; each group stays within a 1s gap, 12s duration, and 30 words. Raw cues show while merging is pending or unavailable.
- **Pronunciation**: Supports `US` and `UK` accents with optional auto-pronounce; ranked `chrome.tts` filters out novelty system voices.
- **Platform limits**: Relies on YouTube's internal caption endpoints, which may change, and does not bypass access restrictions.

</details>

<details>
<summary><strong>Privacy and Permissions</strong></summary>

- `chrome.storage.local` is locked to `TRUSTED_CONTEXTS`; API keys are never exposed to web pages or content scripts.
- Signed caption URLs remain strictly in `MAIN`-world memory and are never persisted.
- Fixed host permissions cover only `https://www.youtube.com/*` and `https://api.dictionaryapi.dev/*`; BYOK hosts use `optional_host_permissions` on demand.
- The merge cache stores only hashes, cue boundaries, and timestamps (30-day TTL, 256 entries / 1 MiB LRU), with no caption text or credentials.
- Zero application telemetry. See [docs/privacy.html](docs/privacy.html) for full details.

</details>

<details>
<summary><strong>Development, Docs, and License</strong></summary>

Node.js 22+ is recommended for checks and packaging:

```sh
npm run check     # node --check syntax validation
npm test          # node --test test/*.test.js
npm run package   # build dist/peekturn-extension-0.3.3.zip
```

Docs: [CONTEXT.md](CONTEXT.md) · [DESIGN.md](DESIGN.md) · [docs/adr/](docs/adr/) · Android companion [Peekturn](https://github.com/Wake-C/peekturn).

License and attributions:

- Code: [Apache-2.0](LICENSE)
- Icons: [Phosphor Icons](https://phosphoricons.com/) (MIT, [licenses/LICENSE-Phosphor.txt](licenses/LICENSE-Phosphor.txt))
- Offline Chinese dictionary: [ECDICT](https://github.com/skywind3000/ECDICT) (MIT, [licenses/LICENSE-ECDICT.txt](licenses/LICENSE-ECDICT.txt))
- English dictionary and selected word audio: [Free Dictionary API](https://dictionaryapi.dev/) (from Wiktionary, CC BY-SA 3.0 / 4.0)
- Full notice: [NOTICE](NOTICE)

</details>
