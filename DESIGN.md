# DESIGN.md — Twiggy Genie (Neo-Brutalist Simple)

## Archetype
Editorial Indian street-poster Neo-Brutalism — crisp, flat, fast, zero AI slop.

## 5 Foundation Tokens
- **Canvas:** `#F6F1E7` (unbleached newsprint cream)
- **Surface:** `#FFFFFF` (hard crisp cards)
- **Ink / Border:** `#111111` (`2px solid #111111`, hard offset shadow `4px 4px 0 #111111`, zero blur)
- **Primary Accent:** `#FF5C2B` (chili vermilion, paired with `#111111` ink — WCAG AA+ contrast ~6:1)
- **Semantic Accents:** `#FFD60A` (turmeric highlight), `#6EE7B7` (safe / pass), `#FF6B6B` (blocked / error)

## Typography (2 families max)
- **Display & UI:** `Space Grotesk` (400–700)
- **Numbers, Prices, Tool Traces & IDs:** `JetBrains Mono` with `tabular-nums`

## Anti-Slop Rules
- Zero purple/indigo blobs, zero blur shadows, zero raw emojis as UI icons (`lucide-react` only).
- Zero vanity stats (only measured `120`, `3,000`, `30/30`, `42/42`).
- Every menu dish displays a verified local Wikimedia photograph in `public/dishes/` (all 46 base dishes covering all 3,000 menu items) with attribution at `/credits`.
- Tactile 8-state buttons (`.nb-btn`) with hard-shadow press-in on `:active` and `prefers-reduced-motion` support.
