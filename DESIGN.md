# DESIGN.md — Twiggy Genie (Hallmark Coral)

System applied from `nutlope/hallmark` v2.0.0 — theme **Coral** (`deal: manual`, `genre: modern-minimal`, `scope: app`). Replaced Neo-Brutalist heavy ink boxes and yellow bars.

## Material & Palette
- **Desk ground:** `--color-desk` (`oklch(94.3% 0.008 64)`) with procedural felt grain (`public/textures/felt.svg`) and left daylight radial.
- **Cotton stock:** `--color-cotton` (`oklch(98.8% 0.0045 80)`) with cotton grain (`public/textures/cotton.svg`), soft lit top-left edge, shade bottom-right, cast falling right.
- **Ink:** `--color-ink` (`oklch(21% 0.012 38)`) and `--color-muted` (`oklch(47% 0.013 45)`).
- **One pressed coral accent:** `--color-paid` (`oklch(55.5% 0.15 33)`), `--color-focus` (`oklch(54% 0.17 30)`).
- **Typography:** `General Sans` (400, 500, 600) throughout + `Geist Mono` (`tabular-nums`) for prices, IDs, and tool traces.

## Controls & Motion
- Letterpress card buttons (`.hm-btn--card`, `.hm-btn--ink`, `.hm-btn--coral`), `8px` radius, subtle hover lift and active press.
- Groove switchers (`.hm-groove`) for 2-tab choices (`Live cart` / `Order history`).
- Sentence-case labels, no tracked eyebrows, no blur gradients, `overflow-x: clip` on `html`/`body`, `prefers-reduced-motion: reduce` honored.
