# Kiroku — Design System (Polar.sh × Warm Japanese Bauhaus · Zen Index)

## Visual Direction
Combines **`polar-sh`**'s ultra-airy sculptural centered minimalism (calm top nav, generous negative space, crisp grotesk display headings, tactile pill controls) with the **Warm Japanese Bauhaus** material palette (`#F6F4EE` washi paper, `#E6E1D7` warm sand, `#111111` sumi ink, `#C84B20` vermilion accent, hairline rules, and pill-shaped episode progress gauges).

## Core Tokens (`client/src/styles/tokens.css`)
- **Canvas (Washi Paper):** `#F6F4EE`
- **Raised / Subtle Surface (Warm Sand):** `#EFECE3`
- **Secondary Surface (Deep Sand):** `#E6E1D7`
- **Hairline Borders:** `#DCD6CA` (subtle), `#BEB8AD` (strong)
- **Ink:** `#111111` (primary), `#333333` (body), `#777777` (muted)
- **Accent (Vermilion / Burnt Orange):** `#C84B20` (hover `#A93D18`, soft tint `#F5E5DE`)
- **Typography:**
  - Display & UI: `Plus Jakarta Sans` / `Inter` / `Noto Sans JP`
  - Technical Metadata (ratings, episodes, dates): `JetBrains Mono` / system monospace
- **Radii:**
  - Pills / Buttons / Tags / Progress Gauges: `9999px`
  - Cards / Modals / Drawers: `16px` (`--radius-lg`)
  - Thumbnails / Inputs: `8px` (`--radius-md`)
- **Layout:**
  - Centered single-column container (`max-width: 960px` for Zen Index, `1120px` for multi-column Seasons/Recommendations grids)
  - Calm single-row top navigation (`Kiroku` left · `My List / Seasons / Recommendations` center · `+ Add Title →` pill right)
  - Ruled horizontal index rows separated by `1px` hairlines on My List
  - Slide-over detail/edit drawer for editing status, rating, progress, notes, and deletion
