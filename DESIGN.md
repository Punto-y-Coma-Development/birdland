# BirdLand design system

Live showcase: open `design-system.html` (run `npx serve .` first).

## Principles
1. **The forest is the frame, the bird is the star.** Greens, bark and moss set the stage; bird photos are cut out (transparent background) so they float over it.
2. **Organic, not geometric.** Soft serif headings (Fraunces with SOFT/WONK axes), leaf and blob shapes, swaying branches.
3. **Calm motion.** Things grow, float and sway; nothing bounces for long. Everything respects `prefers-reduced-motion`.
4. **Credit always visible.** Every photo, cutout and sound shows author + license.

## Files
| File | What it holds |
|---|---|
| `css/tokens.css` | All design tokens (CSS custom properties). Change values here only. |
| `css/components.css` | Base styles, typography, buttons, chips, field, breadcrumbs, bird card, masonry, drawer, tooltip, reveal and ambient animations. |
| `css/site.css` | Home page layout (hero, intro, globe, birds, footer). |
| `js/decor.js` | Procedural SVG objects: leaf, branch, tree (round / pine), treeline, flying bird, flock, falling leaves. |
| `js/motion.js` | Scroll animations: `data-reveal`, `data-split`, `data-parallax`, progress bar. |
| `js/globe.js` | Interactive globe (d3-geo, canvas). |
| `js/birds.js` | iNaturalist data, masonry grid, species drawer. |

## Tokens
**Color.** Primary scale `--green-50 … --green-950`. Supporting naturals: `--moss-*` (accent, new leaf), `--teal-*` (water), `--bark-*` (branches), `--sun-*` (focus, selection, the "you are here" color), `--berry-500` (alerts). Use semantic roles in components: `--color-bg`, `--color-surface`, `--color-ink`, `--color-primary`, `--color-accent`, `--color-border`, `--color-focus`, and `--forest-*` for dark sections. Globe colors are `--globe-*`.

**Type.** Google Fonts: **Fraunces** (display/headings) + **DM Sans** (body/UI). Fluid scale `--text-xs … --text-3xl`. Scientific names use `.sci` (italic, muted). Section labels use `.eyebrow`.

**Space.** 4 px base: `--space-1` (4 px) … `--space-10` (128 px). Page width `--container` (1200 px), side padding `--gutter`.

**Shape.** `--radius-sm/md/lg/xl/pill`, plus organic `--radius-leaf` and `--radius-blob`.

**Elevation.** `--shadow-sm/md/lg`; `--shadow-bird` is a `drop-shadow()` for cutouts (follows the bird's outline).

**Motion.** Easing `--ease-out` (entrances), `--ease-in-out` (state), `--ease-spring` (small pops), `--ease-flutter` (leaves, wings). Durations `--dur-instant … --dur-reveal`, ambient loops `--dur-ambient`. Reveal distance and stagger: `--reveal-distance`, `--stagger`. All zeroed under reduced motion.

## Components
- **Button** `.btn` + `--accent`, `--ghost`, `--sm`, `--icon`.
- **Chip** `.chip` + `--leaf`, `--forest`, `--danger`.
- **Field** `.field` wrapping an input (pill shape, focus ring).
- **Breadcrumbs** `.crumbs` for World › Country › Province.
- **Bird card** `.bird-card` with `__media`, `__body`, `__name`, `__sci`, `__meta`, `__credit`; color moods `.mood-1 … .mood-6`; `.bird-card--photo` when no cutout exists (photo in a blob shape).
- **Masonry** `.masonry`: CSS grid with 8 px rows. Each child sets `--cols` (1 or 2) and `--rows` (computed from the bird's aspect ratio), so tiles vary in **width and height**.
- **Drawer** `.drawer` + `.drawer__panel`, `.drawer__hero`; **Lightbox** `.lightbox`; **Tooltip** `.tooltip`; **Skeleton** `.skeleton`.

## Decorative objects (2D, SVG by code)
```html
<div class="decor sway" data-decor="branch" data-seed="5" data-leaves="30"></div>
<div class="decor" data-decor="tree" data-kind="pine" data-fill="var(--green-500)"></div>
<div data-decor="treeline" data-seed="11" data-fill="var(--green-800)" data-h="200"></div>
<div data-decor="flock" data-birds="5" data-y="22%" data-dur="34"></div>
<div data-decor="leaves" data-n="12"></div>
```
The seed makes each object different but stable between visits. Helper classes: `.sway` (set `--origin`), `.float`.

## Scroll animations
- `data-reveal` (values: none, `left`, `right`, `zoom`, `grow`), stagger with `style="--i:n"`.
- `data-split` on a heading animates it word by word.
- `data-parallax="0.2"` (vertical), `data-parallax-x`, `data-parallax-rotate`; put `data-parallax-host` on the section.
- `.scroll-progress` bar at the top (CSS scroll-timeline where supported).

## Imagery rules
- Prefer **cutouts** (`img/birds/<taxonId>.webp`, transparent WebP, max 900 px). Manifest: `data/cutouts.json`.
- Only cut out photos whose license allows adaptations (CC0, BY, BY-SA, BY-NC, BY-NC-SA). **Never ND.** The cutout keeps the original license and attribution.
- Without a cutout, show the photo with `.bird-card--photo` (organic mask), never a hard rectangle.
