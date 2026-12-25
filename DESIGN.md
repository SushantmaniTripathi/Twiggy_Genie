# Twiggy Genie — Design System (`DESIGN.md`)

Grounded in `anti-slop-design` (warm culinary editorial minimalism — zero purple/indigo gradients, zero raw emoji icons, zero fabricated vanity metrics).

## Color Tokens
- **Canvas:** `#fcfaf7` (warm porcelain parchment)
- **Surface:** `#ffffff` with `1px` `#e7e5e4` (`stone-200`) hairline borders
- **Primary Ink:** `#1c1917` (`stone-900`)
- **Secondary Ink:** `#57534e` (`stone-600`)
- **Brand Accent:** `#c2410c` / `#ea580c` (burnt terracotta / saffron orange, hover `#9a3412`)
- **Safety Verified / Confirm:** `#047857` (`emerald-700`) / `#ecfdf5` tint
- **Budget / Caution:** `#b45309` (`amber-700`) / `#fffbeb` tint
- **Blocked / Destructive:** `#b91c1c` (`red-700`) / `#fef2f2` tint

## Typography & Data Display
- Clean geometric sans (`system-ui` / Next default), sentence-case hierarchy, `text-wrap: balance` on headings.
- Monospace (`font-mono`) strictly for dish IDs, tool names, confirmation IDs, and bearer prefixes (`translate="no"`).
- `tabular-nums` on every price (`₹`), ETA, token count, latency, and split share.
- Loading labels end with `…`; Lucide single-weight (`1.5–2px` stroke) icons only.

## Interaction & Layout Axioms
- **1-to-3 Focus Rule:** One unmistakable primary CTA per panel; max 3 supporting actions.
- **Sequential Reading Rhythm:** Chat + live cart stacked cleanly on mobile (`< lg`), split `1fr / 360px` on desktop (`>= lg`).
- **Accessibility:** Semantic HTML (`<button>`, `<label>`, `<ol>`), `focus-visible:outline-2` rings on every control, `aria-live="polite"` for live order/thinking status, `prefers-reduced-motion` honored, `touch-action: manipulation`.
- **Honest Transparency:** Every bill shows `Subtotal + Packaging ₹0 (demo) + Delivery ₹0 (demo) + GST ₹0 (demo) = Total`. `/evals` shows only measured run artifacts from `evals/results/`.