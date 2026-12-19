---
status: accepted
---

# Single-Pass Dynamic Lookup Popover

Word lookups on YouTube must interrupt watching as briefly as possible, so we render the entire explanation in one dynamically sized popover (`positionLookup()`) with no internal scrolling on standard desktop viewports after it opens. Each popover shows the headword with a hugging speaker button and inline phonetic/POS, core meaning, a borderless left-accented context strip, bilingual examples, and single-row inline near-synonyms and antonyms in one pass, avoiding nested inner-box clutter.

## Considered Options

- **Fixed-height (`480px`) scrollable card**: Simpler CSS positioning, but forces users to scroll inside a small popup to reach examples and synonyms, breaking reading flow.
- **Tabbed or expandable "Show more" sections**: Keeps initial height tiny, but adds extra clicks every time a learner checks context or examples.

## Consequences

- `positionLookup()` must measure natural content height, prefer placing above bottom captions centered within the player bounds, clamp only to real viewport room, and re-run after async dictionary/AI responses render.
- Lookup prompts (`src/prompts.js`) and schema validation (`src/model.js`) must keep meanings, context, examples (max 2), and single-line relations compact so a full entry fits comfortably without vertical overflow.
