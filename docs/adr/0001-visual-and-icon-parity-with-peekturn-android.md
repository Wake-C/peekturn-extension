---
status: accepted
---

# Visual and Icon System Parity with Peekturn Android

`peekturn-extension` is the desktop companion in the Peekturn family (`Wake-C/peekturn`), so we align its visual identity with Peekturn Android v2.10.1 rather than maintaining a separate browser-only aesthetic. All extension surfaces adopt **Crystal Liquid Glass** (light) and **Focus Dark** obsidian frost (dark) with high-readability frosted backing, the `#0066DC` cobalt accent (WCAG AA `>= 4.5:1`), the **Cat 2 · Pale Cream Layered Paper Cat** (`#F6EDD2` median, gradient `#FAF3E1` → `#F1E3BE`, `#202731` fur, `#C47B52` terracotta book) for the extension icon, and official **Phosphor Icons (MIT)** using Regular outlines for default/inactive states and Solid Fill for active states.

## Considered Options

- **Keep v0.3.x sage green (`#1F6B52`) and Lucide outline icons**: Zero migration effort, but visually splits the extension from Peekturn Android and leaves active/inactive icon states less distinct.
- **Hand-coded SVGs or 20%-alpha duotone strokes**: Faster to improvise, but causes inconsistent stroke geometry and muddy contrast over translucent surfaces.

## Consequences

- `src/icons.js`, `popup.html`, and `options.html` must use official Phosphor MIT SVG paths only (never hand-coded paths or duotone alpha fills) and retain MIT license attribution.
- Frosted glass surfaces must maintain high backing opacity so underlying YouTube video frames and page text never cause double-text bleed-through.
