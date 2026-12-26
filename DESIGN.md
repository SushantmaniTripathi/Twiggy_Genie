# DESIGN.md — Twiggy Genie (Culinary Editorial)

Original warm culinary editorial design system — crisp, calm, appetizing, zero AI slop.

## Palette
- **Canvas:** `#FBF9F5` (warm alabaster)
- **Sidebar Linen:** `#F4F0E8`
- **Cards:** `#FFFFFF` with `1px solid #E6DFD2` hairline & soft ambient shadow
- **Primary Ink:** `#1C1917` (deep espresso charcoal)
- **Deep Cardamom Forest (Primary Anchor):** `#163C32`
- **Spiced Terracotta (Action Accent):** `#B84321`
- **Safety / Preferences Mint:** `#ECF7F1` with `#15573C` text

## Typography
- **Display:** `Fraunces` (warm editorial serif, roman 500–600)
- **UI & Body:** `Plus Jakarta Sans` (400–700)
- **Figures / IDs / Traces:** `JetBrains Mono` (`tabular-nums`)

## Layout
- `/genie`: 3-pane full-viewport desktop workspace — left navigation rail (`220px`), center fixed-height scrollable chat desk with emerald/photo welcome banner and 2×2 action cards, right pinned live cart + order history switcher + bottom mint safety preferences summary.
- `/login` & `/signup`: full-bleed split-screen with real Indian food photography on the left and spacious warm-cream form + 3 one-click demo personas on the right.
- Public & utility sections (`/restaurants`, `/menu`, `/orders`, `/group`, `/connect`, `/profile`, `/credits`) share the same warm linen/porcelain header and tokens.
