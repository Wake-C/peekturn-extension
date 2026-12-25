# Design System — Peekturn for YouTube

This document is the single source of truth for visual design, tokens, iconography, and UI behavior in `peekturn-extension`. It aligns the desktop extension with **Peekturn Android v2.10.1** while respecting desktop YouTube ergonomics.

## 1. Visual Direction & Principles

- **Family parity with Peekturn Android**: Share the same **Crystal Liquid Glass** (light) and **Focus Dark** obsidian frost (dark) surface language, **cobalt `#0066DC`** brand accent, **Cat 2 · Pale Cream Layered Paper Cat** app icon, and **Phosphor Icons (MIT)** UI iconography.
- **Editorial restraint ("de-slop")**: Prioritize crisp typographic hierarchy, clean hairline dividers, and generous breathing room. Avoid nested card-inside-card clutter, decorative pill bloat, and unnecessary helper copy — let the layout explain itself.
- **Calm zero-config FTUE**: When no AI key is configured, show a quiet Free Dictionary status pill (`Free · AI setup` / `Free Dictionary`) rather than error banners or blocking setup modals.
- **WCAG AA contrast**: All interactive text, labels, links, and active accent fills must meet at least `4.5:1` contrast in both light and dark themes.

## 2. Surface, Color & Theme Tokens

### Surface Style
- **Crystal Liquid Glass (Light)**: Translucent frosted surfaces (`backdrop-filter: blur(...) saturate(...)`) over a high-opacity light backing (`>= 0.88–0.94` alpha on floating popovers and panels) with crisp specular hairline borders. Never allow video frames or underlying YouTube text to bleed through into double-text.
- **Focus Dark (Obsidian Frost)**: Translucent dark obsidian frost with high-readability dark backing, subtle light hairline borders, and deep elevation shadows so surfaces stay legible over dark YouTube chrome and bright video scenes.
- **Video Caption Overlay**: Keep a crisp, high-contrast opaque/near-opaque dark pill behind video subtitles — do **not** apply muddy glass blur over bright video frames where subtitle legibility would suffer.

### Accent & Semantic Palette
- **Light Primary Accent**: `#0066DC` (Cobalt Blue — meets WCAG AA `>= 4.5:1` on white/light glass), with matching darker hover state and soft translucent cobalt tint for active highlights and focus rings.
- **Dark Primary Accent**: Luminous cobalt tint tuned for dark obsidian surfaces (`>= 4.5:1` contrast against dark backing), with subtle dark-cobalt active fills.
- **Focus Mode Backgrounds**:
  - Light Focus: clean light neutral page canvas matching Crystal Liquid Glass.
  - Dark Focus: deep player-matched dark canvas so the player and surround feel seamless.
  - Comments in Focus Mode (when enabled): always preserve YouTube's native theme colors inside `#comments`.

### Theme Resolution
- **Watch page (Transcript & Lookup Popover)**: Follow YouTube's dark/light state (`html[dark]`) during normal browsing; switch strictly to the user's saved `focusTheme` (`light` | `dark`) while Focus Mode is active.
- **Toolbar Popup & Settings Page**: Follow OS `prefers-color-scheme` (`light` | `dark`).

## 3. App Icon Specification

- **Artwork**: **Cat 2 · Pale Cream Layered Paper Cat** (`ios-cat-2-pale-cream.jpg`) — peeking tuxedo cat over an open layered paper book on a soft pale cream gradient background (`#FAF3E1` top-left → `#F8F1DE` top-center → `#F1E3BE` bottom-right; median `#F6EDD2`).
- **Sampled palette**: Charcoal fur `#202731`, peach inner ears `#D4997B`, cream pages `#F9F1DE`, terracotta cover `#C47B52`, spine `#BC724B`.
- **Rendering & framing**: Continuous superellipse squircle (`p = 4.5`) with an 82% subject-framed crop (`770×770` centered at `(512, 524)`), Lanczos resampling, gentle unsharp mask on `16px`/`32px`/`48px`, and a subtle `#202731` inner hairline (~7–9% alpha) on `32px`/`48px`/`128px` for crisp separation against light Chrome toolbars.
- **Usage**: Toolbar action (`16`, `32`), extension management & CWS store (`48`, `128`), Settings header mark, Transcript header mark, and the YouTube player Focus Mode button.

## 4. In-App Icon System

- **Library**: Official **Phosphor Icons (MIT)** only — commercial-safe for Peekturn ecosystem distribution.
- **Weight pairing**:
  - **Regular** (clean outline) for default / inactive states.
  - **Solid Fill** for active / pressed states (such as active Focus Mode, active Following playback, active Captions toggle, active/playing speaker controls).
- **Hard bans**:
  - **Never** hand-code custom LLM SVG paths for standard UI icons.
  - **Never** use muddy 20%-alpha duotone strokes.
  - **Do not** retain or add legacy Lucide icon paths; keep `src/icons.js`, `popup.html`, and `options.html` unified on Phosphor.

## 5. Word Lookup Popover Contract

The Lookup Popover is Peekturn's signature interaction and must preserve every rule below:

### Single-Pass Anatomy (Top to Bottom)
1. **Header**: Headword (`<h2>`) with the primary pronunciation **speaker button hugging the headword**, compact inline phonetic/POS metadata (and US/UK accent triggers where shown), and the Close button aligned right.
2. **Core Meaning**: Plain-language primary sense in clear editorial typography.
3. **Context Strip**: **Borderless left-accented strip** (vertical cobalt accent bar on the left, subtle/clean ground — **no** heavy inner bordered box) explaining the exact clicked occurrence.
4. **Examples**: Up to two complete sentences (bilingual English + Chinese translation in `zh` mode; English only in `en` mode) with compact inline speaker buttons and clean spacing — **no** nested bordered box around each example.
5. **Relations**: Near-synonyms and antonyms rendered as **single-row inline relations** separated from examples by a crisp hairline divider.
6. **Footer**: Minimal action bar with **Replay** and **Resume** (when the lookup paused active playback) or **Close** (when the video was already paused).

### Dynamic Zero-Scroll Sizing & Positioning
- Size the popover dynamically to its natural content height so **no internal scrolling occurs after the popover opens** on standard desktop viewports.
- Do **not** impose an artificial fixed height cap (such as `480px`); clamp only to real viewport room (`height - inset * 2`).
- Prefer placing the popover **above bottom captions**, horizontally centered within the player bounds; for transcript clicks, place below or above based on available room.
- Re-measure and re-position immediately after async dictionary or AI responses render so the card never clips off-screen.

### Playback & Dismissal Contract
- Clicking a word pauses playback immediately and highlights the selected word in both the Caption Overlay and Transcript.
- Clicking outside the popover dismisses it and **resumes playback only if the lookup interrupted active playback**; an already-paused video stays paused.
- Clicking the Close button or pressing `Escape` dismisses the popover while keeping playback paused.

## 6. Watch Page, Popup & Settings UI Rules

- **Interactive Transcript**:
  - Anchor the active cue on the **third visible row** (two cues above for context) with bottom padding (`~70%` of list height) so short panels or wrapped lines never clip the active sentence.
  - Manual scrolling pauses auto-follow temporarily (resumes after idle timeout or immediately via the Follow button).
  - Below-player placement aligns flush with the player width; narrow viewports and YouTube theater mode temporarily fall back from `Right` to `Below`.
- **Toolbar Popup (`popup.html`)**:
  - Compact single-column surface (`320px` wide): brand + Settings trigger, clickable Dictionary/AI mode bar, Video captions toggle, Transcript placement segmented control (`Right` / `Below` / `Hidden`), Explanation language segmented control (`English` / `简体中文`), and Focus Mode group (`Light` / `Dark`, `Show comments`).
- **Settings Page (`options.html`)**:
  - Progressive disclosure: keep the page focused on **AI Provider** (presets: OpenAI, Gemini, DeepSeek, OpenRouter, Custom; Base URL, Model, API key, `Disable thinking mode` toggle, `Test connection`) and **Reading** (Explanation language, Pronunciation accent, `Preview voice`, `Automatically pronounce selections`, `Merge caption cues into sentences`).
  - Keep optional English/Chinese system prompt overrides inside a collapsed-by-default **Advanced** disclosure at the bottom of Options, with per-language **Restore default** controls.
- **Accessibility & Motion**:
  - Maintain clear `:focus-visible` rings, semantic `aria-pressed` / `aria-current` / `role="status"` states, and `@media (prefers-reduced-motion: reduce)` fallbacks across all surfaces.
