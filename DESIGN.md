# BirdLand design system

The design system now lives as a Claude Design System artifact named **BirdLand** (tokens, type, components with previews, brand book). This file is the short version for the repository; the code below is the source of truth, and the artifact mirrors it. When you change a token here, change it there too.

## Direction: a compact field instrument
1. **The bird is the star; the interface is an instrument.** Quiet chrome: hairline borders, small controls, no big hero.
2. **Dense, not cramped.** 13px body, 4px spacing grid, 28px controls, 36px panel headers.
3. **Data reads as data.** Counts and dates in IBM Plex Mono with tabular numbers; uppercase 11px labels.
4. **Nature, restrained.** The forest lives in the dark chrome (top bar, map panel, status bar) and a faint flock crossing the map.
5. **Credit always visible.** Every photo, cutout and sound shows author + license; credits are one click away in the status bar.

## Files
| File | What it holds |
|---|---|
| `css/tokens.css` | All design tokens (CSS custom properties). Change values here only. |
| `css/components.css` | Base, type helpers, button, segmented control, chip/badge, breadcrumbs, field, panel, key/value table, group bar (family select + group chips + Practice), bird tile (grid + list view), masonry, pager, search popover (species + places), where table, modal (species view), lightbox, tooltip, reveal and ambient motion. |
| `css/game.css` | Game page: setup panel (mode cards, small segmented controls), progress (stacked bars, legend dots, per-group rows), HUD + progress meter, question layouts, answer options (name and photo), song player, type box, feedback strip, result screen. |
| `css/site.css` | App shell: top bar, two-pane workspace, status bar, credits popover, narrow-screen stacking. |
| `js/decor.js` | Procedural SVG decor (treeline, flock; leaf, branch and tree remain available). |
| `js/motion.js` | `data-reveal` scroll reveal (also inside scrolling panels). |

## Tokens in brief
- **Color.** Scales `--green-*`, `--moss-*`, `--teal-*`, `--bark-*`, `--sun-*`, `--berry-*`. Roles: `--color-bg` (gutters), `--color-surface` (panels), `--color-surface-muted` (headers, zebra rows), `--color-surface-sunken` (wells), `--color-ink` / `-muted` / `-subtle`, `--color-primary` / `-soft`, `--color-accent`, `--color-border` / `-strong`, `--color-focus`, `--color-danger` / `-soft` / `-ink`. Dark chrome: `--forest-bg`, `--forest-surface`, `--forest-raised`, `--forest-border`, `--forest-ink`, `--forest-muted`. Map: `--globe-*` (names kept from the globe era).
- **Type.** IBM Plex Sans (`--font-body`) + IBM Plex Mono (`--font-mono`), Google Fonts. Fixed scale `--text-2xs` 10px … `--text-2xl` 24px; weights 400/500/600.
- **Space.** `--space-0` 2px, `--space-1` 4px … `--space-8` 48px. Sizes: `--control-sm/md/lg` 24/28/32, `--bar-h` 44, `--pane-head` 36, `--status-h` 24, `--sidebar-w` 400.
- **Shape.** `--radius-xs/sm/md/lg` 2/4/6/8, `--radius-pill`; `--radius-blob` only behind cutouts.
- **Motion.** `--dur-fast` 120ms, `--dur-slow` 320ms, `--dur-reveal` 420ms, `--reveal-distance` 8px, `--stagger` 30ms. Off under `prefers-reduced-motion`.

## Imagery rules
- Prefer **cutouts** (`img/birds/<taxonId>.webp`, transparent WebP, max 900 px), manifest `data/cutouts.json`. Only the bird is kept; background and anything not part of the bird is removed.
- Only licenses that allow adaptations (CC0, BY, BY-SA, BY-NC, BY-NC-SA). **Never ND.** The cutout keeps the original license and attribution.
- Without a cutout, the photo fills the tile (`.bird-card--photo`), with its credit.

## Game patterns
- **Right / wrong** use `--color-primary` / `--color-danger` (soft backgrounds, 1px inset ring) plus a ✓ / ✗ glyph, never color alone.
- **Progress** is a 6px stacked bar: mastered `--color-primary`, learning `--sun-300`, rest `--color-surface-sunken`; due-for-review dot `--berry-500`.
- **Keys** are shown as `kbd` on every option and action (`1`–`4`, `↵`, `?`, `esc`).
- Mystery images use neutral alt text ("Mystery bird") so the answer isn't read out.
