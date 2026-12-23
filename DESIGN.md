# My Ticket — Design System (Vanilla CSS)

**Status:** Draft for owner approval (Outer Space, 22 Dec 2026). Nothing in this file is applied to app code until the owner approves it and Batches D1 and D2 in `audit/MASTER_PLAN.md` run.
**Scope:** Every buyer, organiser, admin and scanner screen, 320 px to 2560 px wide, light and dark.
**Stack:** Plain CSS custom properties and classes. **No Tailwind, no CSS-in-JS, no new UI libraries.**

Precedence (from `AGENTS.md` and D-228): approved frames in `design/approved/` are the spec, and they beat `docs/DECISIONS.md`. The owner's newer instructions beat older frames. Where this file conflicts with an older frame or decision, the conflict is listed in §12 and needs the owner's approval together with this file.

---

## 1. Principles

1. **High-trust, crisp, mobile-first ticketing** for Accra and events everywhere. Neutral Luma surfaces, one monochrome action colour (Luma Mono #353535 / #FFFFFF), Cranberry brand accent for links and highlights, clear prices, and no decoration that gets in the way of buying.
2. **One palette, one type scale, one spacing scale, one radius scale.** Every screen uses the same tokens.
3. **The right container for the task.** Multi-step forms and checkout are full pages. Quick single choices are bottom sheets (§7).
4. **Accessible by default:** WCAG 2.2 AA, 44 × 44 px targets, one clear focus ring, reduced-motion support.
5. **Motion is purposeful and restrained (§14).** Feedback, spatial continuity and rare delight only; transform/opacity; reduced-motion fallbacks.
6. **No business logic in style work.** Visual batches never change RPCs, payment or hold logic, or state handlers.

---

## 2. Vanilla CSS Architecture

| Rule | Detail |
|---|---|
| Single source of truth | `src/styles/tokens.css` holds **every** global token. It stops importing `design/v13.1/tokens.css`, and the legacy v13.1 Paper/Ink/Ember values are retired. `design/v13.1/tokens.css` stays on disk only as a historical reference. |
| Load order | `src/app/globals.css` imports `tokens.css` → `components.css` → `shared.css`, then the global sheets. Route sheets may only **use** tokens (`var(--…)`). They never redefine them. |
| Zero competing palettes | The route-scoped namespaces `--hm-*`, `--si-*`, `--af-*`, `--pi-*`, `--ds-*`, `--ac-*`, `--as-*`, `--ad-*`, `--ao-*`, `--dc-*`, `--ft-*` (and the legacy `--paper`/`--sand`/`--ember` set) stop redefining colours, fonts, radii or spacing. If a route needs a local alias, it points at a global token (`--hm-page: var(--bg-page)`) and D2 removes it. |
| Zero `!important` | The 7 current `!important` rules (`ticket.css:195-197, 644-645`, `gate-frames.css:335, 337`) are removed by fixing specificity or source order. New `!important` is not allowed. |
| Zero hard-coded colour | No hex, `rgb()` or named colours in component or route CSS, except the fixed-theme scanner tokens (§3.4). Every colour comes from a semantic token so dark mode can never leak a light-mode hex. |
| One dark-mode convention | Dark values are declared exactly twice, both in `tokens.css`: `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { … } }` and `:root[data-theme="dark"] { … }`. Route sheets never add their own dark blocks. |
| Cascade layers (optional) | If ordering conflicts persist, use `@layer tokens, base, components, routes;` declared once in `globals.css`. |
| No bridge override file | The Luma palette is installed **directly** in `tokens.css` and adopted by each stylesheet. Do **not** add `src/styles/luma-bridge.css` or high-specificity `html:root:not([data-luma-off])` override blocks. D2 removes every duplicate route-scoped colour block so no override hack remains. |
| No per-event tints | Per-Event Tints are **dropped** (owner, 16 Dec). No `[data-tint="..."]` selectors, no `src/lib/ui/luma-tints.ts`, no organiser tint picker. |
| Naming | Primitives keep the shared `sc-*` classes in `src/components/ui/` + `components.css`/`shared.css`. Route classes keep their prefixes but only reference global tokens. |

---

## 3. Colour — Unified Luma Light & Dark Palette

**Source:** the owner's **My Ticket × Luma Color System** pack, supplied 22 Dec 2026. It replaces the earlier D-199/D-200 neutral palette in this draft. Ratios below were re-computed with the WCAG relative-luminance formula; where the pack's own figure differs slightly, the computed value is shown.

**Per-Event Tints are dropped** (owner decision, 16 Dec). The pack's optional `[data-tint="..."]` blocks and `src/lib/ui/luma-tints.ts` are **not** part of this system.

### 3.0 Luma primitives (reference scale, declared in `tokens.css`)

| Group | Primitives |
|---|---|
| Neutrals | `--luma-white: #FFFFFF`, `--luma-gray-10: #F8F8F8`, `--luma-gray-20: #ECECEC`, `--luma-gray-30: #E0E0E0`, `--luma-gray-40: #D4D4D4`, `--luma-gray-50: #B5B5B5`, `--luma-gray-60: #959595`, `--luma-gray-70: #757575`, `--luma-gray-80: #555555`, `--luma-gray-90: #353535`, `--luma-gray-100: #232323`, `--luma-black: #151515` |
| Cranberry (brand) | `-5 #FFF3F5`, `-10 #FFE1E6`, `-20 #FFBFCA`, `-30 #FC8DB4`, `-40 #F55790`, `-50 #E9286D`, `-60 #D01A5F`, `-70 #B20D4F` |
| Supporting hues | Barney `--luma-barney-50: #BA50E8`, Purple `--luma-purple-50: #7E4FF7`, Blue `--luma-blue-50: #2378F6`, Orange `--luma-orange-50: #F26C27` — **fallback ticket posters and decorative gradients only**, never text or controls |
| Green | `-5 #ECFCED`, `-10 #D4F3D7`, `-30 #7EE296`, `-50 #2CB552`, `-70 #188C3B`, `-80 #10742F` |
| Yellow | `-5 #FEF7E8`, `-10 #FCECC8`, `-30 #F6CF74`, `-50 #EAAD24`, `-60 #D69610`, `-90 #826019` |
| Red | `-5 #FFF4F2`, `-10 #FFE2DD`, `-30 #FF867C`, `-50 #F23B31`, `-70 #BA231D` |

Components use the **semantic** tokens below, not primitives directly.

### 3.1 Surfaces, text, lines

| Token | Light | Dark | Use / contrast |
|---|---|---|---|
| `--bg-page` | `#F8F8F8` | `#151515` | Page background (canvas) |
| `--bg-card` | `#FFFFFF` | `#232323` | Cards, sheets, full-page form surfaces |
| `--bg-soft` | `#ECECEC` | `#2C2C2C` | Soft pills, secondary buttons, chips, option rows |
| `--bg-raised` | `#FFFFFF` | `#2C2C2C` | Popovers, sticky bars over content |
| `--bg-inset` | `#ECECEC` | `#1C1C1C` | Input wells on cards, table header rows |
| `--bg-menu` | `rgba(255, 255, 255, 0.88)` | `rgba(35, 35, 35, 0.88)` | Frosted sticky nav and floating menus: `backdrop-filter: blur(12px)` (`-webkit-` too) + `box-shadow: inset 0 0 0 1px var(--divider)` |
| `--divider` | `rgba(21, 21, 21, 0.08)` | `rgba(255, 255, 255, 0.08)` | Frosted-surface hairline |
| `--text` | `#151515` | `#FFFFFF` | Primary text (17.2:1 on page / 18.3:1) |
| `--text-2` | `#555555` | `#D4D4D4` | Secondary text (7.0:1 / 12.3:1) |
| `--text-muted` | `#6E6E6E` | `#959595` | Meta text (4.8:1 on page, 5.1:1 on card / 5.3:1 on card). On light `--bg-soft` it is 4.3:1, so meta on soft fills uses `--text-2`. |
| `--text-placeholder` | `#757575` | `#959595` | Placeholder text (4.6:1 on card / 5.3:1 on card) |
| `--text-inverse` | `#FFFFFF` | `#151515` | Text on `--action` |
| `--line` | `#E0E0E0` | `#353535` | Decorative dividers only |
| `--line-strong` | `#8A8A8A` | `#757575` | Input and control borders (3.45:1 on white / 3.41:1 on card; meets 3:1 non-text) |

### 3.2 Actions, brand, focus, overlays

| Token | Light | Dark | Use / contrast |
|---|---|---|---|
| `--action` | `#353535` | `#FFFFFF` | Primary button fill — **Luma Monochrome (default)** |
| `--action-fg` | `#FFFFFF` | `#151515` | Primary button label (12.3:1 / 18.3:1, AAA) |
| `--action-hover` | `#151515` | `#ECECEC` | Pointer hover only |
| `--action-active` | `#151515` | `#D4D4D4` | Pressed |
| `--action-disabled-bg` | `#ECECEC` | `#2C2C2C` | Disabled fill |
| `--action-disabled-fg` | `#959595` | `#757575` | Disabled label (exempt from contrast) |
| `--brand` | `#E9286D` | `#FC8DB4` | Brand accent: highlights, selected marks, icons (not body text in light: 4.0:1 on page) |
| `--brand-ink` | `#D01A5F` | `#FC8DB4` | Links and brand-coloured text (4.95:1 / 8.36:1) |
| `--brand-pale` | `rgba(233, 40, 109, 0.133)` | `rgba(233, 40, 109, 0.18)` | Soft brand wash behind icons/badges |
| `--brand-tint` | `#FFE1E6` | `#3D1122` | Brand tint background |
| `--focus` | `#151515` | `#FFFFFF` | Focus ring |
| `--scrim` | `rgba(21, 21, 21, 0.48)` | `rgba(0, 0, 0, 0.64)` | Behind sheets and dialogs |
| `--selection` | `#FFE1E6` / text `#151515` | `#3D1122` / text `#FFFFFF` | Text selection |

Optional Cranberry CTA — **not the default**, kept only as a commented alternative in `tokens.css`:

```css
/* OPTIONAL Cranberry CTA (not default): Light #D01A5F (5.26:1) / Dark #E9286D, label #FFFFFF */
```

### 3.3 Semantic status

| Role | Base hue | Ink (text/icon) Light | Ink Dark | Tint Light | Tint Dark |
|---|---|---|---|---|---|
| Success `--success*` | `#2CB552` | `--success: #10742F` (5.55:1) | `--success: #7EE296` (11.5:1) | `--success-bg: #D4F3D7` (soft `#ECFCED`) | `--success-bg: #122E1C` |
| Warning `--warning*` | `#EAAD24` | `--warning: #826019` (5.44:1) | `--warning: #F6CF74` (10.6:1) | `--warning-bg: #FCECC8` (soft `#FEF7E8`) | `--warning-bg: #33270D` (soft `#2C230E`) |
| Danger `--danger*` | `#F23B31` | `--danger: #BA231D` (5.91:1) | `--danger: #FF867C` (6.70:1) | `--danger-bg: #FFE2DD` | `--danger-bg: #3B1716` |
| Info `--info*` | `#2378F6` | `--info: #1C5EC1` (6.1:1) | `--info: #7DAFFD` (7.1:1) | `--info-bg: rgba(35, 120, 246, 0.10)` | `--info-bg: rgba(35, 120, 246, 0.18)` |

Base hues are for fills, dots and icons; text uses the ink. Info is not in the pack's table; it uses the Luma supporting Blue with AA-safe inks. Status is never shown by colour alone: pair it with an icon or a text label.

### 3.4 Fixed-theme door gate scanner (D-92, D-222)

The gate scanner and scan verdicts keep one look in both themes. Tokens live in `tokens.css` under `.gate, .gate-frame`:

| Token | Value | Text on it |
|---|---|---|
| `--scan-bg` | `#151515` | `#FFFFFF` |
| `--scan-valid` | `#2CB552` | `#151515` (6.8:1) |
| `--scan-invalid` / wrong event | `#F23B31` | `#FFFFFF` (3.86:1 — passes only as large text, ≥ 24px or ≥ 18.66px bold; the verdict headline is large, smaller labels on red use `#151515` at 4.9:1) |
| `--scan-warn` / already used | `#EAAD24` | `#151515` (9.1:1) |
| `--scan-muted` | `#959595` | — |

The gate route's `themeColor` (`src/app/gate/layout.tsx`, `#000000`) moves to `#151515`.

### 3.5 Luma ambient wash (hero / discover)

`--hero-wash` (legacy `--hm-grad`) moves into `tokens.css` and replaces the old green-cyan-periwinkle gradient. It is used only on the homepage hero and Discover wash (D-215):

```css
/* Light */
--hero-wash: linear-gradient(180deg, rgba(80, 64, 163, 0.19) 0%, rgba(137, 78, 184, 0.137) 26%, rgba(211, 108, 166, 0.08) 52%, rgba(244, 137, 133, 0.027) 76%, rgba(244, 137, 133, 0) 100%);
/* Dark */
--hero-wash: linear-gradient(180deg, rgba(99, 79, 209, 0.22) 0%, rgba(154, 86, 214, 0.15) 26%, rgba(216, 108, 179, 0.085) 52%, rgba(244, 138, 134, 0.03) 76%, rgba(244, 138, 134, 0) 100%);
```

Held fix H10 (grain, no curves, full width, no 3D) waits for the owner's design preview (§11). Text over the wash must still meet 4.5:1 against the lightest and darkest stop.

### 3.6 Shadows

Surfaces at rest are separated by tone, not shadow. Shadows are only for things that float:

| Token | Light | Dark |
|---|---|---|
| `--shadow-sheet` | `0 -8px 32px rgba(21,21,21,.16)` | `0 -8px 32px rgba(0,0,0,.56)` |
| `--shadow-pop` | `0 8px 24px rgba(21,21,21,.14)` | `0 8px 24px rgba(0,0,0,.48)` |
| `--shadow-bar` | `0 -1px 0 var(--line), 0 -8px 24px rgba(21,21,21,.06)` | `0 -1px 0 var(--line), 0 -8px 24px rgba(0,0,0,.40)` |

### 3.7 Viewport & PWA colours

- `viewport.themeColor` in `src/app/layout.tsx` (today `#F7F2EA` / `#14110E`) and `src/app/(home)/page.tsx` (today `#F7F7F7` / `#111111`): light `#F8F8F8`, dark `#151515`.
- `public/manifest.webmanifest`: `background_color` and `theme_color` (today `#F7F2EA`) → `#F8F8F8`.

### 3.8 Legacy token migration map (D1 aliases → removed in D2)

| Legacy token(s) | Maps to |
|---|---|
| `--paper`, `--hm-page`, `--si-page`, `--pi-page`, `--p` | `--bg-page` |
| `--surface`, `--white`, `--hm-card`, `--si-card`, `--pi-card`, `--card` | `--bg-card` |
| `--sand`, `--hm-soft`, `--si-soft`, `--pi-soft` | `--bg-soft` |
| `--hm-menu` | `--bg-menu` |
| `--line`, `--hm-line` | `--line` |
| `--field-border`, `--hm-field` | `--line-strong` |
| `--ink`, `--hm-text` | `--text` |
| `--ink-2` | `--text-2` |
| `--muted`, `--hm-text-2` | `--text-muted` |
| `--ph` | `--text-placeholder` |
| `--btn-bg`, `--hm-btn` | `--action` |
| `--btn-fg`, `--hm-btn-text` | `--action-fg` |
| `--ember` | `--brand` |
| `--ember-deep` | `--brand-ink` |
| `--ember-tint` | `--brand-tint` |
| `--forest` | `--success` |
| `--gold`, `--warn` | warning base; `--gold-ink` → `--warning` |
| `--danger`, `--invalid` | `--danger` (ink) |
| `--valid` | success base |
| `--hm-grad` | `--hero-wash` |

### 3.9 Colour discipline: monochrome structure, Cranberry as a reserved accent (design review)

The previous draft named Cranberry for "links and highlights" but gave no limits, which invites the accent spreading across chips, badges and icons. Rules:

| Allowed for Cranberry | Not allowed |
|---|---|
| Inline text links (`--brand-ink`) and link hover | Primary or secondary buttons (Luma Mono only) |
| The active state of navigation items (underline or text, never a filled pill) | Card borders, section backgrounds, dividers |
| A "Live" / "Selling fast" status dot or small badge, always with text | Selected chips, selected tiers, steppers (use `--action` fill) |
| Text selection (`--selection`) and the focus of brand marks (wordmark only if the logo is Cranberry) | Decorative icons, price text, form labels |
| Error is **not** Cranberry: errors use `--danger` | Using Cranberry and danger red next to each other as if they were the same signal |

- Budget: at most one Cranberry element per viewport outside inline links. If a screen has two, one is wrong.
- Selected states are monochrome (`--action` fill, `--action-fg` text, plus `aria-pressed`/`aria-checked`), so "selected" and "brand" never compete.

### 3.10 Surface elevation and hairlines (design review)

- **Light:** page `#F8F8F8`, card `#FFFFFF`. The step is small, so content cards get a 1px `--line` (`#E0E0E0`) hairline. No shadow at rest.
- **Dark:** page `#151515` → card `#232323` → raised `#2C2C2C`. The step is visible, so dark cards use **no** hairline; nested elements on a card use `--bg-soft` `#2C2C2C`. Popovers and sticky bars use `--bg-raised` plus `--shadow-pop`/`--shadow-bar`, and in dark mode add `inset 0 0 0 1px var(--divider)` so the edge reads.
- `--line` `#E0E0E0` / `#353535` is decorative only. Anything that identifies a control (inputs, secondary outlined buttons, steppers) uses `--line-strong` (≥ 3:1).
- **Frosted nav:** `--bg-menu` at 0.88 opacity, `blur(12px) saturate(1.4)`, inset 1px `--divider` hairline on all sides for the floating pill, and only a bottom hairline for a full-width sticky bar. A hairline under the bar appears only once the page is scrolled (a scroll-driven or class toggle that changes opacity, never layout). Solid `--bg-page` fallback via `@supports not (backdrop-filter: blur(1px))`. Reduced transparency and high contrast preferences make it solid (§14.11).

The ember `Continue` button still visible on staging's "Choose tickets" sheet (`--btn-bg: #B93A19`) is a leftover of the retired Ember look. D1 moves it to `--action`.

---

## 4. Typography

### 4.1 Family (D-198)

```css
--font-sans: -apple-system, BlinkMacSystemFont, "Inter Home", "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif;
--font-mono: ui-monospace, SFMono-Regular, Menlo, monospace; /* ticket codes / references only */
```

- Keep the two `"Inter Home"` `@font-face` rules in `shared.css` (latin + latin-ext). The latin-ext file contains `₵`, `ɛ` and `ɔ`; the latin-only `inter-latin.woff2` does not.
- Syne (`--display`) and JetBrains Mono (`--mono`) are retired from product UI once every area uses the new look (D-213).

### 4.2 Scale — 8 steps replace the ~45 distinct sizes in `src/styles/`

| Token | Phone < 768 | ≥ 768 | Line height | Weight | Use |
|---|---|---|---|---|---|
| `--fs-display` | 32px | 40px | 1.1 | 700 | Homepage hero headline, "You're in" title |
| `--fs-h1` | 28px | 32px | 1.15 | 700 | Page titles |
| `--fs-h2` | 22px | 24px | 1.25 | 700 | Section headings ("Featured", "Other cities", "Trusted by") |
| `--fs-h3` | 18px | 18px | 1.3 | 600 | Card titles, sheet titles, tier names |
| `--fs-body-lg` | 17px | 17px | 1.45 | 400 / 600 | Button labels, lead paragraphs |
| `--fs-body` | 16px | 16px | 1.5 | 400 | Body text, **all inputs** (prevents iOS zoom) |
| `--fs-small` | 14px | 14px | 1.45 | 400 / 500 | Meta lines, helper text, table cells (D-214) |
| `--fs-caption` | 12px | 12px | 1.35 | 500 | Badges, timestamps. Nothing below 12px. |

- Weights: 400, 500, 600, 700 only. Secondary text in `--text-2` uses weight ≥ 500 at caption/small sizes.
- Prices use `MoneyText`: `GH¢ 250.00` format (non-breaking space after GH¢, two decimals, never wraps, D-201) with `font-variant-numeric: tabular-nums`. Countdowns and hold timers, quantities, and table numbers are tabular too.
- `clamp()` is allowed only for the scanner verdict headline.

### 4.3 Tracking, wrapping and optical alignment (added in the design review)

Large text set at default tracking looks loose; small text needs a little air. Tracking is size-specific:

| Token | Value | Applies to |
|---|---|---|
| `--track-display` | `-0.03em` | `--fs-display` |
| `--track-h1` | `-0.02em` | `--fs-h1`, `--fs-h2` |
| `--track-h3` | `-0.01em` | `--fs-h3` |
| `--track-body` | `0` | body, buttons, inputs |
| `--track-caption` | `0.01em` | `--fs-caption`, uppercase-free badges |

- Headings use `text-wrap: balance`; paragraphs and card titles use `text-wrap: pretty` to avoid single-word last lines.
- `font-optical-sizing: auto`; on Apple devices `Inter Home` is not used because the system font is first, which is intended (D-198).
- Type sizes stay in px for token simplicity, but body copy is never set below 16px on phone, and layouts must survive 200% text zoom (WCAG 1.4.4): no fixed-height text containers.
- Icons align optically with their label: 1px nudge allowed only through padding, never negative margins that break the 44px target.
- Section headings sit on the same left edge as the cards below them, including when a section has a trailing "See all" link.

### 4.4 Vertical rhythm

- Within a card: label → value 4px, stacked meta lines 4px, groups 12px.
- Between a section heading and its content: 12px phone / 16px desktop.
- Between homepage/event sections: 32px phone / 48px desktop / 64px ≥ 1440. Sections never use one-off margins.
- Card padding: 16px phone, 20px ≥ 768 for content cards; tier cards 16px.

---

## 5. Spacing, Radius, Layout, Touch

### 5.1 Spacing (`--s-*`, 4 px base)

| Token | Value | | Token | Value |
|---|---|---|---|---|
| `--s-1` | 4px | | `--s-6` | 24px |
| `--s-2` | 8px | | `--s-8` | 32px |
| `--s-3` | 12px | | `--s-10` | 40px |
| `--s-4` | 16px | | `--s-12` | 48px |
| `--s-5` | 20px | | `--s-16` | 64px |

Existing `--s1`…`--s10` names become aliases of `--s-*` in D1 and are removed in D2.

### 5.2 Radius

| Token | Value | Use |
|---|---|---|
| `--r-xs` | 6px | Badges, small chips |
| `--r-sm` | 8px | Thumbnails, small controls |
| `--r-md` | 14px | Inputs, option rows, tier cards |
| `--r-lg` | 20px | Cards, event cards |
| `--r-xl` | 28px | Sheets (top corners), dialogs |
| `--r-full` | 999px | Buttons, pills, steppers, avatars |

### 5.3 Layout

- Page gutter `--gutter`: 16px (< 768), 20px (768–1023), 32px (≥ 1024). **Every** section on a page, including "More like this", "Report this event" and "Picked by city" on the event page, uses the same gutter (held fix #4).
- Content widths: 960px default, 1200px for organiser/admin dashboards and wide home grids; full-page forms use a 560px column (720px when they have a side summary from 1024).
- Event cards (Option 1): phone lists use **88px** square compact rows; the Featured rail is a **240px** mobile swipeable track; desktop grids are **4 columns of ~276px from 1280px+**.
- Breakpoints: 360, 768, 1024, 1280, 1440. Prefer width and container queries; **no `max-height` pixel hacks** (the 8 rules in `home.css:1404-1428` are replaced by flex/grid flow, `min-height: 100svh` and `clamp()`).
- Heights: `100dvh` for app shells and full-page forms, `100svh` for the hero. No padding a height to force a fit (AGENTS.md). Scroll-snap stays unused except the approved Option 1 homepage Featured rail (`scroll-snap-type: x mandatory`); see §15.

### 5.4 Touch and safe areas

- Minimum target 44 × 44 px (D-224). Icon buttons are 44 px boxes even when the glyph is 20–24 px.
- Gap between adjacent targets ≥ 8 px.
- `viewport-fit=cover` is already set; fixed headers, sticky bottom bars, sheets and toasts pad with `env(safe-area-inset-*)`.
- Sticky bottom bars: `padding-bottom: calc(var(--s-3) + env(safe-area-inset-bottom, 0px))`, and the page gets matching bottom padding so the bar never covers content or the primary action (checked at 0/25/50/75/100% scroll).
- `-webkit-tap-highlight-color: transparent`, `touch-action: manipulation` on controls, inputs ≥ 16px. Never disable zoom.
- Press feedback on every tappable control: `transform: scale(var(--press-scale))` (0.97) on `:active`, cards 0.985 (§14.3). The pressed state changes colour or scale only, never size or position in layout.
- Hover styles exist only inside `@media (hover: hover) and (pointer: fine)`, so a tap never leaves a stuck hover.
- `user-select: none` on buttons, steppers and chips (never on content or inputs), so long-press does not select the label.

---

## 6. Interactive States & Accessibility

```css
/* Pointer hover only — never sticks after a tap */
@media (hover: hover) and (pointer: fine) {
  .sc-btn-primary:hover { background: var(--action-hover); }
  .sc-card-link:hover { background: var(--bg-soft); }
}
.sc-btn:active:not(:disabled) { transform: scale(var(--press-scale)); transition: transform var(--dur-instant) var(--ease-out); }
.sc-btn-primary:active:not(:disabled) { background: var(--action-active); }

/* One focus ring, everywhere */
:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
:focus:not(:focus-visible) { outline: none; }

.sc-btn:disabled, .sc-btn[aria-disabled="true"] { background: var(--action-disabled-bg); color: var(--action-disabled-fg); cursor: not-allowed; transform: none; }
```

- **Single ring rule.** A control gets exactly one focus indicator. Never draw a ring on both a wrapper and its inner input. Staging's Search sheet shows a thick double white border because the input and its wrapper are both outlined; the fix is to style only the outer field (`:focus-within` on the wrapper, `outline: none` on the inner input) **or** only the input, never both.
- Composite controls (segmented controls, radio cards, chips) show the ring on the visible label via `:has(:focus-visible)`, and the native input itself draws nothing.
- **Focus not obscured (WCAG 2.4.11):** `scroll-padding-top` equals the sticky header height, and `scroll-padding-bottom` equals the sticky bar plus consent banner reserve.
- Selected state: selected chips/tiers use `--action` fill with `--action-fg` text plus `aria-pressed`/`aria-checked`; selection is never colour-only.
- Errors: text under the field, linked with `aria-describedby`, `--danger` plus an icon.
- **Motion:** the full system, tokens and reduced-motion rules are in §14. It replaces the blanket "no decorative motion" of D-216 / D-224 with purposeful motion (owner request, 22 Dec). `--dur-press` is retired in favour of `--dur-instant`.
- Live updates (quantity, totals, search results) go through a polite `aria-live` region.

---

## 7. Overlay vs. Full-Page Policy

### 7.1 Decision rule (owner requirement 1)

| Task type | Container | Examples |
|---|---|---|
| **Full page** — multi-field forms, multi-step flows, anything with a running total or payment | Dedicated page with step header and sticky bottom action bar | **Get tickets / Choose tickets**, **Pay for N tickets**, free-ticket claim, **New ticket type**, **Edit a ticket type**, Add/Edit coupon, organiser payout details |
| **Bottom sheet** — one quick choice or a short read-only view | Sheet from the bottom, grabber, title + close | Choose a city, Filter, Search, Share, Add a coupon entry (single field), "Keep My Ticket one tap away" tip |
| **Dialog** — blocking confirmation | Centred dialog (desktop) / bottom sheet (phone) | Cancel order, delete ticket type, destructive confirms |
| **Full-screen menu** — phone navigation | Full-screen overlay (§8.5) | Phone menu |

Bottom sheets are **never** used for checkout, payment, or ticket-type forms.

### 7.2 Full-page flow shell

```
┌──────────────────────────────────────┐
│ ←   Checkout                    🔒   │  sticky step header, 56px + safe-area top
│     Step 1 of 2 · Tickets            │
├──────────────────────────────────────┤
│ [poster] Event title                 │  event summary row
│          Sat 6 Mar · Venue, Accra    │
│                                      │
│ Choose tickets                       │
│ ┌──────────────────────────────────┐ │
│ │ General                −  0  +   │ │  one card per tier, its own stepper
│ │ GH¢ 109.64  All fees included    │ │
│ └──────────────────────────────────┘ │
│ …scrollable body…                    │
├──────────────────────────────────────┤
│ Tickets held for 10:00   Total       │  sticky bottom bar + safe-area bottom
│ GH¢ 0.00                 [Continue →]│
└──────────────────────────────────────┘
```

- **Header:** `←` back (44 px, `aria-label="Back"`, returns to the previous step or the event page), title, step line ("Step 1 of 2 · Tickets"), optional lock icon on payment. On desktop, keep the site header above it.
- **Body:** scrolls in the document. Content column 560px centred on desktop; from 1024 a 320px summary column may sit on the right.
- **Sticky bottom bar:** left side shows context (hold countdown "Tickets held for mm:ss", "Total · N tickets") and the total in `--fs-h3` tabular; right side holds one primary pill CTA (**44px** tall). Background `--bg-raised`, `--shadow-bar`, safe-area padding.
- Phone: full width. Desktop: the same page layout (not a modal), which replaces the D-229 centred 560px dialog and the phone bottom sheet once approved (§12).
- Deep-linkable URL where a route exists, so browser Back works.

**Mobile-native behaviour (design review):**
- The shell is `min-height: 100dvh`; the header pads `env(safe-area-inset-top)`, the bar pads `env(safe-area-inset-bottom)`.
- **Back keeps state:** `←` from Payment to Tickets restores the selected tier and quantity. The in-app `←` and browser Back behave the same. Leaving the flow entirely with a live hold asks nothing extra, but the hold countdown stays visible on return.
- **Keyboard:** inputs are ≥ 16px, `enterkeyhint` is "next"/"done", and the focused field scrolls into view (`scroll-margin-bottom` = bar height + 16px). When the on-screen keyboard covers the sticky bar on iOS, the bar must not float over the field being typed: use `interactive-widget=resizes-content` in the viewport meta where supported, and otherwise let the bar scroll with the page bottom on payment (it is `position: sticky`, not `fixed`, so it sits after the content when the keyboard shrinks the visual viewport). D2 verifies on an iPhone-size WebKit viewport.
- **Price summary always visible:** the sticky bar shows "Total · N tickets" and the total; the payment step repeats the breakdown (tier × qty, fees, coupon) in the order summary card. Fees are never revealed only at the end.
- **Error placement:** validation errors appear under the field and the first invalid field is focused and scrolled into view; payment errors appear above the sticky bar, never hidden behind it.
- No horizontal swipe between steps (conflicts with iOS back-swipe).

### 7.3 Bottom sheet rules (fixes the staging Filter and Search sheets)

- One shell for every sheet: `--bg-card`, top radius `--r-xl`, grabber 36 × 4 px, header row with title (`--fs-h3`) and a 44 px close button, optional sticky footer.
- Structure: `display: grid; grid-template-rows: auto minmax(0, 1fr) auto;` with `max-height: min(88dvh, 100dvh - env(safe-area-inset-top) - 16px)`. Only the **body** scrolls (`overflow-y: auto; overscroll-behavior: contain`). Header and footer never scroll away and never overlap content.
- **Filter sheet defect:** the "When" chips are clipped under the top edge and "Over GH¢ 500.00" is clipped behind the "Clear all / Show 19 events" footer. Fix: the chips start **below** the sheet header with `--s-4` top padding and a scroll start of 0; the body gets `padding-bottom: var(--s-4)` and the footer is a separate grid row, not an overlay. Add a soft fade mask only if content actually scrolls.
- **Search sheet defect:** it floats as a top sheet with homepage content peeking below. Search becomes a bottom sheet (or full-height sheet on phone) using the same shell, with the single focus ring from §6.
- Sheets pad the bottom with `env(safe-area-inset-bottom)`. Dismiss by close button, scrim tap, swipe down on the grabber, or Escape. Focus moves in on open and returns to the trigger on close.
- "Choose a city" already works well as a lightweight picker: keep it, restyled with the shared shell.
- **Feel (design review):** grabber area is a 44px-tall drag zone even though the bar is 36 × 4px. The sheet follows the finger while dragging and settles with `--ease-drawer` (§14.4). A flick down or a drag past ~30% dismisses; a short drag springs back.
- The scrim fades in over `--dur-base` and dims to `--scrim`; tapping it closes.
- Height uses `dvh` (`max-height: min(88dvh, 100dvh - env(safe-area-inset-top) - 16px)`), never `vh`, so the iOS toolbar does not clip the footer.
- Page behind is scroll-locked while open, and the lock is released with the scroll position restored, so closing never jumps the page.
- One overlay at a time. A sheet never opens on top of another sheet; if a second choice is needed, it replaces the first inside the same shell with a back chevron in the header.

### 7.4 No raw browser controls

- Every `<fieldset>` gets `border: 0; margin: 0; padding: 0; min-inline-size: 0;` and its `<legend>` is styled as a label. Staging shows the browser's grey fieldset box around "What is wrong?" (Report this event) and around the tier list (Choose tickets).
- Radio and checkbox options are full-width rows (**44–48px**) with the control at the left, `--r-md`, `--bg-soft` or card fill, and a selected state.
- Native `<select>`, file inputs and scrollbars follow tokens (`accent-color: var(--action)`, `color-scheme`).

---

## 8. Component Specifications

### 8.1 Event cards

- **Layouts:** list row (phone "Coming up"), grid card (Featured, search results, "More like this").
- Poster: fixed aspect ratio (list 1:1 thumbnail **88px**, `--r-md`; Featured rail cards **240px** wide on phone; grid 4:5 or 1:1, `--r-lg` top), `object-fit: cover`, reserved space to avoid layout shift.
- Text slots, in order: date/time line (`--fs-small`, `--text-2`), title (`--fs-h3`, max 2 lines, clamp), venue · city (`--fs-small`, `--text-2`), price "From GH¢ 250.00" or "Free" (`--fs-body`, 600, tabular).
- **Repeated alignment (fixed slots):** in a grid row every card has the same poster ratio, the same date line position, a title slot reserved for 2 lines (short titles keep the empty line), a one-line venue slot (ellipsis), and the price pinned to the bottom of the card. Badge space is reserved even when a card has no badge, so a "Featured" or "Sold out" badge never pushes content. Cards in one row therefore start and end on the same lines at every width.
- List rows: thumbnail size fixed, text block vertically centred against the thumbnail, price aligned to the trailing edge in a fixed-width column with tabular digits.
- Missing images show the Luma-hue fallback poster in the same frame, never a collapsed box.
- Surface `--bg-card`, radius `--r-lg`, no shadow at rest; hover (pointer) tone step to `--bg-soft`; pressed scale 0.985; focus ring on the card link.
- Paid placements may carry a small "Featured" badge (`--fs-caption`) — **only if the owner confirms** (held fix #8 removes the "Paid placements" label).
- Opening an event always loads it scrolled to the top (held fix #5).

### 8.2 Full-page checkout and ticket selector (EgoTickets / Shoobs pattern)

Applies to **Get tickets / Choose tickets**, **Pay for N tickets**, and free-ticket claim.

**Step 1 — Tickets**
- Step header: `←` Back · "Checkout" · "Step 1 of 2 · Tickets".
- Event summary row: 56px rounded-square poster (`--r-sm`), title (`--fs-h3`), date · venue (`--fs-small`, `--text-2`).
- "Choose tickets" heading (`--fs-h2`).
- **One card per tier** (`--bg-card`, `--r-md`, 1px `--line`, padding `--s-4`): tier name (`--fs-h3`), meta ("All fees included", "Admits 4", sale-window note), price (`--fs-body-lg`, 700, tabular), and **its own inline `− n +` stepper** on the right (each button 44 px, value tabular, `aria-live` announces changes). Sold-out or closed tiers are disabled with a text label.
- Remove the raw fieldset border and the single shared stepper at the bottom of the current sheet.
- Sticky bottom bar: "Total · N tickets" + total on the left, pill "Continue →" on the right (disabled until at least one ticket).
- **Behaviour constraint:** `/api/checkout/hold` takes one `tierId` + `quantity`. Per-tier steppers are a **presentation change only**: raising a tier's stepper selects that tier and sets its quantity, and the other tiers show 0 (choosing another tier resets the previous one). Buying several different tiers in one order would be a product and backend change and is **out of scope** unless the owner asks for it.

**Step 2 — Payment ("Pay for N tickets")**
- Step header: `←` Back (returns to Step 1 with the selection kept) · "Checkout" · "Step 2 of 2 · Payment" · lock icon.
- Order summary card (tier × quantity, fees, coupon line, total), buyer fields (Name, Phone, Email) with visible labels, payment method (MoMo networks first, then card), coupon entry (single field may open as a small sheet), Turnstile.
- Sticky bottom bar: hold countdown ("Tickets held for mm:ss", tabular) + total on the left, pill "Pay GH¢ X" on the right.
- The MoMo pending screen stays a full page (D-230).

### 8.3 Organiser tables and ticket-type forms

- **Tables (D-214):** dense but 44 px targets; header row `--bg-inset`, `--fs-small` 600 `--text-2`; cells `--fs-small`; numeric columns right-aligned and tabular; row hover tone step; status pills use semantic tokens with text. On phone, tables become stacked rows with label/value pairs.
- **New ticket type / Edit a ticket type (owner requirement 1):** open as a **full page** using the §7.2 shell, not the current `.og-sheet` bottom sheet. Header: `←` Back · "New ticket type" or "Edit ticket type". Fields in one column (560px): name, price (GH¢, decimal keypad), quantity available, admits per ticket, sales period, per-order max, visibility. Sticky bottom bar: secondary "Cancel" (edit also gets a quiet "Delete" that opens a confirm dialog) and primary "Save ticket type". Unsaved changes ask before leaving through the in-app Back.
- Organiser money screens (`.om-*` / `.mn-*` duplication, P3-1) adopt the same table, card and pill primitives.

### 8.4 Offline gate scanner

- Fixed theme (§3.4), full-height `100dvh`, safe-area padding.
- Finder area centred, large verdict headline readable at arm's length in daylight, verdict colour plus word plus icon (VALID / ALREADY USED / INVALID / WRONG EVENT).
- Primary actions at the bottom in the thumb zone, ≥ 56px tall; offline/queued-scans indicator always visible.
- Ticket matching uses the ticket token, not the holder name (P1-8, handled in Batch 2C; D2 only restyles).

### 8.5 Navigation bar and phone menu

**Top bar (all widths):** frosted Luma surface (`--bg-menu`, `backdrop-filter: blur(12px)`, inset 1px `--divider` hairline), solid `--bg-page` fallback where `backdrop-filter` is unsupported. Wordmark left; desktop links Explore · For organisers · Help; search field (desktop) or search icon (phone); **Your tickets**; "Sell tickets"; menu button (phone).

**"Your tickets" as a ticket icon (owner requirement 4):**
- Replace the "Your ticket" text link in `SiteHeader` with a ticket-outline icon button (24 px glyph in a 44 × 44 px target), placed where the text link is today, before "Sell tickets".
- `aria-label="Your tickets"`; desktop pointer users also get `title="Your tickets"` as a tooltip. Optional small count badge only if a count is already available without new data calls.
- Colour `--text`; hover tone `--bg-soft` circle (pointer only); focus ring per §6; `aria-current="page"` on ticket pages.
- Same icon and label in the phone menu row and on every shell that renders the header (`HomeScreen`, `DiscoverShell`, `EventShell`, `PublicInfoChrome`, `StatusScreen`, ticket shells).
- Keep the current visibility rule (shown when signed in or a ticket is cached) and the existing `useTicketHref()` destination. Label changes from "Your ticket" to "Your tickets" (D-220 wording) — confirm with the owner.

**Phone menu — full screen (held fix #6, Partiful reference):**
- Full-screen overlay (`100dvh`, `--bg-page`), not a top sheet. Top row: wordmark left, circular 44 px `×` close button right.
- Full-width rows ≥ 44px with a divider (`--line`) and a right chevron: Explore ›, For organisers ›, Help ›, Your tickets › (with ticket icon), Account ›.
- Bottom, stacked full-width pills: secondary **Sign in** (`--bg-card` fill, 1.5px `--line-strong` border) and primary **Sell tickets** (`--action`), above the safe-area inset. Signed-in users see Account instead of Sign in.
- Focus trapped while open, Escape closes, focus returns to the menu button.
- Polish (design review): the `×` sits exactly where the menu button was; safe-area padding top and bottom; rows use `--fs-h2` weight 600 with `--s-4` vertical padding and 1px `--line` dividers; the two bottom actions are visually separated from the list by free space, with **Sell tickets** primary and **Sign in** secondary; one container entrance, no row stagger (§14.5). Background scroll locked while open.

### 8.6 "You're in" purchase confirmation (owner requirement 2)

- **Top bar:** `←` back (left, `aria-label="Back to event"`, goes to the event page, or home if unknown) and/or `×` close (right, `aria-label="Close"`, goes to home). At least one is always visible, including on late-payment and refund variants.
- Content unchanged in meaning: success mark, "You're in" / "You're in, {name}.", ticket summary card, saved/sent notes.
- **Actions:** primary "Open my ticket" (and wallet button if available), plus a visible secondary **"Explore more events"** linking to `/search` (all events). Refund variants keep their existing "Find other events" link, relabelled "Explore more events" for consistency.
- On phone the actions stack full width; from 768 they sit in a row or a right-hand card.

### 8.7 Home "Trusted by" logo marquee (owner requirement 3)

- Position: directly **after the "Other cities" section** and before the Sell band / footer on the homepage.
- Heading `<h2>` "Trusted by" (`--fs-h2`), optional.
- Logos: monochrome, `--text-2` at ~70% opacity (hover/focus restores full opacity on pointer), uniform height 28px phone / 36px desktop, equal gaps `--s-8`, vertically centred.
- Implementation: a CSS-only track (`display: flex; width: max-content; animation: marquee 40s linear infinite`), content duplicated once with `aria-hidden="true"` on the copy for a seamless loop; edges fade with a mask. Pauses on hover and on focus-within, and has a 44px pause/play button beside the heading, because moving content longer than 5s needs a pause control (WCAG 2.2.2; §14.8).
- `prefers-reduced-motion: reduce`: no animation; show a static, wrapping logo row (or a manually scrollable row).
- Accessibility: the list is a `<ul>` with each logo `alt="{Partner name}"`; the duplicate is hidden from assistive tech; nothing flashes.
- **Owner input needed:** which partner/organiser logos to show, and the logo files with permission to use them. Do not invent or use placeholder brands. Until logos are supplied, the component is built and previewed on `/design-system` only.

### 8.8 Forms and inputs

- Field: min-height **44px**, `--r-md`, `--bg-card`, 1.5px `--line-strong`, **16px** text everywhere (prevents iOS zoom), visible label above (`--fs-small`, 600), helper text below.
- Focus: single ring (§6). Invalid: `--danger` border plus message.
- Correct keyboards: `inputmode="tel"`, `"email"`, `"decimal"` for prices, `"numeric"` for codes.

### 8.9 Buttons

- Pill (`--r-full`). Primary, secondary, quiet and destructive buttons, inputs and pills are **44px** tall with **15–16px** labels; primary uses `--action`/`--action-fg`; secondary `--bg-soft`/`--text`; quiet text button; destructive uses `--danger`.
- One primary action per view. Labels name the action ("Continue", "Pay GH¢ 250.00", "Save ticket type").

---

## 9. Staging Defects → Required Fix

| # | Where (staging screenshot) | Defect | Fix (spec) | Batch |
|---|---|---|---|---|
| S1 | Report this event | Browser grey `<fieldset>` box around "What is wrong?"; cramped spacing | Fieldset reset, radio option rows, `--s-4` gaps (§7.4) | D1 (reset) + D2 |
| S2 | Choose a city | Works well | Keep as bottom sheet; adopt shared sheet shell | D1 |
| S3 | Search | Thick double white focus border; top sheet floating over homepage | Single focus ring (§6); Search as bottom/full-height sheet with shared shell (§7.3) | D1 + D2 |
| S4 | Filter | "When" clipped at top; "Over GH¢ 500.00" clipped above footer | Grid sheet with fixed header/footer and scrolling body (§7.3) | D1 |
| S5 | Choose tickets | Fieldset border, one shared stepper, cramped bottom sheet, ember CTA | Full page, per-tier steppers, sticky total bar, `--action` CTA (§8.2) | D1 (CTA) + D2 |
| S6 | Choose tickets / Continue | Ember primary instead of the Luma monochrome action | `--action` tokens (`#353535` / `#FFFFFF`) | D1 |

---

## 10. Owner Requirements (22 Dec 2026)

| Req | Requirement | Spec | Batch |
|---|---|---|---|
| 1 | Get ticket, Pay for ticket, New ticket type, Edit a ticket type (and similar forms) open as full pages | §7.1, §7.2, §8.2, §8.3 | D2 |
| 2 | "You're in" gets a back arrow or close, and "Explore more events" | §8.6 | D2 |
| 3 | "Trusted by" logo marquee after "Other cities" | §8.7 | D2 |
| 4 | "Your tickets" in the nav bar is a ticket icon | §8.5 | D2 |

---

## 11. Held Fixes Reported by Events & Ticketing App (from the owner, 14 Dec; none applied yet)

| # | Fix | Handling |
|---|---|---|
| H2 | Phone footer too long: remove the cities list and the "Prices include all fees. Pay with mobile money…" line on phone | D2 (phone only, < 768) |
| H3 | Hero city picker spacing | D2 |
| H4 | Phone event page: "More like this…", "Report this event", "Picked by city" touch the left edge | D2 (shared gutter §5.3) |
| H5 | Tapping an event on the homepage opens it scrolled to the middle | D2 (scroll to top on navigation; UI-only) |
| H6 | Full-screen phone menu with **Sign in** and **Sell tickets** buttons | D2, §8.5 (Partiful reference supplied 22 Dec) |
| H7 | Homepage category buttons shift when tapping through categories on phone | D2 (fixed slot widths, no layout shift) |
| H8 | Remove "Paid placements" from Featured | D2 removes the label; a small "Featured" badge on paid cards is **unconfirmed** by the owner |
| H9 | Footer headings look like link text | D2 (headings `--fs-small` 700 `--text`, links `--text-2`) |
| H10 | Hero redesign: remove 3D, add grain, remove top curves, full width | **Design preview first** — not built until the owner approves a preview |
| H12 | Search filters look cluttered | D2 fixes clipping (S4); simplification waits for a **design preview** |
| H1 | Dedicated category pages from "Browse by category" | **New route / product decision** — owner approval needed |
| H11 | "Show all" events page | Check whether `/search` already covers it; **product decision** |
| HV | Hero swipeable event cards (Dec 14 video) | **Design preview first** (phone + desktop) |
| HP | Luma palette pack (22 Dec), Per-Event Tints dropped | **Resolved** — locked into §3 |
| HB | tk1 primary covered by sticky header at 1024×600 | D2 may fix via sticky offsets/scroll padding without restyling the header; otherwise stays a known expected failure |

---

## 12. Conflicts With Existing Frames / Decisions (need owner approval with this file)

1. **D-229** (locked): phone checkout is a bottom sheet and desktop checkout is a centred 560px dialog. **Owner requirement 1** makes checkout a full page on all widths. Approving this file approves superseding D-229 for checkout.
2. **Approved frames** for the checkout sheet (s04 series), the ticket-type sheet (`.og-sheet`) and the "You're in" confirmation stay the reference for content and copy, but their container changes per requirements 1 and 2. `npm run sbs` comparisons against those frames will differ by design; D2 records the new baselines.
3. **D-216 / D-224** (no decorative motion): superseded by the Motion & Micro-Interaction System in §14, following the owner's 22 Dec request to include motion. Motion is limited to purposeful feedback, overlays and the rare "You're in" moment, and respects reduced motion. Approving this file approves that replacement.
4. **AGENTS.md**: "Do not restyle the footer or the sticky header in this batch." Requirements 4 and held fixes H2/H9 touch the header and footer; they run only in D2 after approval.
5. **Per-tier steppers vs one tier per hold:** see §8.2 behaviour constraint.
6. **D-199 / D-200** (locked 8 Dec): neutral greys `#F7F7F7`/`#111111` and black `#111111` / white primary buttons. The owner's Luma pack (22 Dec) replaces these with Luma neutrals and the Luma Mono button (`#353535` light / `#FFFFFF` dark) plus the Cranberry brand accent. Approving this file approves that replacement.
7. **D-206** (hero H green-to-blue-lilac gradient exception): replaced by the Luma ambient wash (§3.5) if the owner approves.
8. **D-228** (dark mode keeps white primary buttons with dark text): unchanged in substance; the dark canvas becomes `#151515`.

### 12.1 Design Flaws Found & Fixed (design review, 22 Dec 2026)

Reviewed against the Emil Kowalski, Apple, UI/UX Pro Max, taste-skill, mobile-native, modal/overlay, repeated-alignment, WCAG, animation-performance, animate, choreography and animation-opportunity skills. The Luma palette itself stays locked.

| # | Flaw in the previous draft | Why it was weak | Fix |
|---|---|---|---|
| F1 | Blanket "no decorative motion" (D-216/D-224) with only press and sheet transitions | Left taps, sheets, menus and the purchase confirmation feeling static, and contradicted the owner's wish for motion | New §14 Vanilla CSS Motion System: purposeful, transform/opacity only, tokenised, reduced-motion aware |
| F2 | Press scale 0.98 and `--dur-press: 120ms` on release timing | Too subtle to feel tactile; inconsistent with the 0.97 convention | `scale(0.97)` on `:active` (cards 0.985), press-in `--dur-instant`, release `--dur-fast` (§14.3) |
| F3 | Reduced motion set every transition to ≤ 0.01ms | Removed even helpful opacity fades; skills recommend gentler motion, not none | Tokens retuned under reduced motion: opacity fades of 120ms stay, transforms/slides/marquee/staggers go; no `!important` (§14.11) |
| F4 | Easing `cubic-bezier(.2,.8,.2,1)` only, no exit timing | Built-in-ish curve, no distinction between enter, exit, drawer | Emil/Ionic curves: strong ease-out, ease-in-out, drawer curve; exits faster (`--dur-exit`) (§14.2) |
| F5 | No tracking or text-wrap rules | Large headings look loose and titles can end with orphan words | Size-specific tracking, `balance`/`pretty` (§4.3) |
| F6 | No vertical rhythm between sections or inside cards | Spacing depended on each page's stylesheet | Rhythm table for intra-card, heading-to-content and section gaps (§4.4) |
| F7 | Card alignment said "fixed slots" without defining them | Rows can still misalign when titles wrap or badges appear | Explicit reserved slots: 2-line title, 1-line venue, pinned price, reserved badge space (§8.1) |
| F8 | Cranberry described as "links and highlights" with no limits | Accent creep across chips, badges, icons | Colour discipline table and one-accent-per-viewport budget; selection stays monochrome (§3.9) |
| F9 | Elevation in light vs dark not distinguished | Light cards on `#F8F8F8` can disappear; dark cards with hairlines look boxed | Light cards get a `--line` hairline; dark cards rely on tone steps; raised dark surfaces get a divider inset (§3.10) |
| F10 | Frosted nav specified but no scrolled state, fallback or preference handling | Blur can fail, and transparency hurts low-vision users | Scrolled-only bottom hairline, `@supports` solid fallback, reduced-transparency and more-contrast fallbacks (§3.10, §14.11) |
| F11 | Full-page checkout lacked keyboard, back-state and error rules | iOS keyboard can cover fields or the sticky bar; Back could lose the selection | Keyboard-safe sticky bar, back restores selection, error focus/scroll rules (§7.2) |
| F12 | Sheets lacked drag feel, scroll lock and stacking rules | Sheets can feel abrupt, the page can jump on close, nested sheets confuse | Drag zone, flick dismiss, drawer settle, scroll lock with restore, one overlay at a time (§7.3, §14.4) |
| F13 | Phone menu had structure but no motion or thumb placement | Close control far from the open control costs reach | Close `×` where the menu button was, one container entrance (§8.5, §14.5) |
| F14 | Marquee paused only on hover/focus | Touch users cannot hover; WCAG 2.2.2 requires a pause mechanism | Visible 44px pause/play button (§8.7, §14.8) |
| F15 | Hover media was guarded, but tap highlight and long-press selection not fully specified | Text selection on long-press feels un-native | `user-select: none` on controls only (§5.4) |
| F16 | Step transitions and stepper feedback unspecified | Quantity and total changes can jump | Instant digits with fixed tabular width, opacity crossfade of totals, fade-only step change (§14.6) |

---

## 13. Verification Checklist (D1 and D2)

- `npm run typecheck`, `npm run lint`, `npm run build`, `npm run build:worker`, `npm run test:unit` pass.
- All 24 Playwright spec files in `e2e/` pass, including the `@axe-core/playwright` checks (zero serious/critical violations). The tk1 1024×600 expected failure stays expected unless fixed.
- `/design-system` (and `/preview/components`) reviewed in light and dark at 320, 390, 768, 1024, 1440.
- `rg '!important' src/styles` returns nothing; `rg '#[0-9a-fA-F]{3,8}' src/styles --glob '!tokens.css'` returns only fixed-theme scanner values.
- No `luma-bridge.css`, no `[data-tint` selectors, no legacy warm hexes (`#f7f2ea`, `#14110e`, `#1c1814`, `#8c8170`, `#0e5a3a`, `#f0b323`, `#b93a19`, `#d9441e`) anywhere in `src/`.
- `themeColor` and manifest colours match §3.7.
- No horizontal scroll from 320 to 2560; sticky bars never cover content or the primary action.
- Reduced motion verified for sheets and the marquee.
- Motion checks (§14): every transition/animation touches only `transform`, `opacity` or `clip-path` (`rg -n 'transition:' src/styles` reviewed; no `transition: all`, no `ease-in`, no animated `width|height|top|left|margin`); durations come from `--dur-*` tokens.
- Playwright: `prefers-reduced-motion: reduce` emulation shows sheets/menus as fades with no translate, and the marquee static; `prefers-reduced-transparency` shows a solid nav.
- Layout shift: CLS measured on home, event, checkout and confirmation stays < 0.1; card rows align (equal slot tops) at 390, 768, 1024, 1440.
- Touch: `:active` press scale visible, no stuck hover after tap on mobile emulation; all targets ≥ 44px.

---

## 14. Motion & Micro-Interaction System (Vanilla CSS)

The owner asked on 22 Dec 2026 to include motion. This section replaces the blanket "no decorative motion" rule (D-216 / D-224) with a disciplined system: motion is **feedback, spatial continuity and rare delight**, never decoration on things people use all day. No animation libraries. CSS transitions, `@starting-style`, and CSS keyframes only.

### 14.1 Principles

1. **Frequency decides.** Things used constantly (typing, keyboard focus moves, category/filter taps, tab switches) get instant state changes or press feedback only. Occasional surfaces (sheets, menus, dialogs, toasts) get standard motion. Rare, emotional moments ("You're in") get the delight budget.
2. **Every animation names its purpose:** feedback, spatial consistency, state indication, or preventing a jarring change. "It looks cool" is not a purpose.
3. **Compositor-only.** Animate `transform` and `opacity`. `clip-path` is allowed for the checkmark draw and hold-to-confirm fills. Never animate `width`, `height`, `top`, `left`, `margin` or `padding`. Never `transition: all`.
4. **Strong custom curves, never `ease-in`** on UI. Exits are faster than entrances and leave the way they came in.
5. **UI motion stays ≤ 320ms.** Press feedback 100–160ms.
6. **Interruptible.** Use transitions (they retarget mid-flight) for anything a user can trigger twice quickly: steppers, toggles, toasts, sheets.
7. **One entrance per container.** If a sheet or menu moves in, its contents are already there. No parent slide plus child stagger.
8. **Never block interaction.** Anything visible is clickable immediately, including during a stagger.
9. **Never animate from `scale(0)`.** Entrances start at `scale(0.96)` + `opacity: 0`.
10. **Keyboard-initiated actions never animate.**

### 14.2 Motion tokens (in `src/styles/tokens.css`)

```css
:root {
  /* Durations */
  --dur-instant: 100ms;  /* press-in, colour/opacity state flips */
  --dur-fast: 160ms;     /* press release, chips, small popovers, tooltips */
  --dur-base: 240ms;     /* dialogs, toasts, step changes, menu */
  --dur-sheet: 320ms;    /* bottom sheets and full-screen menu enter */
  --dur-exit: 200ms;     /* every exit: faster than its entrance */
  --dur-celebrate: 480ms;/* "You're in" only */

  /* Curves (Emil Kowalski / Ionic vocabulary) */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);     /* strong ease-out: entrances, exits, press */
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1); /* on-screen movement between states */
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);  /* iOS-like sheet / drawer curve */
  --ease-hover: ease;                             /* hover colour changes */
  --ease-linear: linear;                          /* marquee, progress ring, countdown */

  /* Distances & scales */
  --press-scale: 0.97;
  --press-scale-card: 0.985;
  --enter-rise: 8px;
  --sheet-travel: 100%; /* sheet/menu travel; 0% under reduced motion */
  --enter-scale: 0.96;  /* dialog/popover start scale; 1 under reduced motion */
  --stagger-step: 40ms;
}
```

The existing repo sheet transition (`280ms cubic-bezier(0.32, 0.72, 0, 1)`) already uses the drawer curve; keep it and align it to `--dur-sheet` / `--ease-drawer`.

### 14.3 Tactile press, hover, selection

```css
.sc-btn, .sc-chip, .sc-stepper button, .hm-icon-btn, .sc-card-link {
  transition: transform var(--dur-fast) var(--ease-out),
              background-color var(--dur-instant) var(--ease-hover),
              color var(--dur-instant) var(--ease-hover);
}
.sc-btn:active:not(:disabled), .sc-chip:active, .sc-stepper button:active:not(:disabled),
.hm-icon-btn:active { transform: scale(var(--press-scale)); }
.sc-card-link:active { transform: scale(var(--press-scale-card)); }

@media (hover: hover) and (pointer: fine) {
  .sc-btn-primary:hover { background: var(--action-hover); }
  .sc-card-link:hover .sc-card-media img { transform: scale(1.02); } /* image only, card stays put */
}
```

- Press feedback starts on pointer-down (`:active`), never only on release.
- Cards do not lift or cast shadows on hover; only the poster image scales slightly inside its clipped frame.
- Selected chips/segments change fill instantly to near-instantly (`--dur-instant`); no sliding indicator animation on filters used many times per visit.

### 14.4 Bottom sheets, dialogs, toasts

| Surface | Enter | Exit | Notes |
|---|---|---|---|
| Bottom sheet | `translateY(var(--sheet-travel, 100%))` → `0`, `--dur-sheet`, `--ease-drawer`; scrim `opacity 0 → 1`, `--dur-base` | `translateY(0)` → `var(--sheet-travel, 100%)`, `--dur-exit`, `--ease-out`; scrim fades `--dur-exit` | Same path in and out. Prefer native `<dialog>` + `@starting-style` + `transition-behavior: allow-discrete` so exit animates without JS timers. |
| Centred dialog (desktop confirms) | `opacity 0 → 1` + `scale(var(--enter-scale, 0.96)) → 1`, `--dur-base`, `--ease-out`, origin centre | `opacity → 0` + `scale → var(--enter-scale, 0.98)`, `--dur-exit` | Modals stay centre-origin. |
| Toast | `translateY(100%)` → `0` + fade, `--dur-base`, `--ease-out` | same edge, `--dur-exit` | Transitions, not keyframes, so stacked toasts retarget. |
| Popover / anchored menu (desktop) | `opacity` + `scale(var(--enter-scale, 0.97)) → 1`, `--dur-fast`, origin at trigger | `--dur-instant` fade | |

- Drag-to-dismiss: while dragging, the sheet follows the finger 1:1 with no transition; on release it settles with `--ease-drawer`. Dismiss on a flick (velocity) or past ~30% of sheet height. This gesture logic already exists or is added only as presentation; it never touches business state.
- Scroll inside a sheet: `overscroll-behavior: contain`; the page behind is locked while any modal overlay is open (`overflow: hidden` on `html`/`body`, restoring scroll position on close).

### 14.5 Full-screen phone menu

- Enter: overlay `opacity 0 → 1` with `translateY(calc(-1 * var(--enter-rise))) → 0`, `--dur-base`, `--ease-out`. The rows and bottom buttons arrive **with** the overlay (one entrance per container), no per-row stagger, because the menu is opened often.
- Exit: `opacity → 0`, `--dur-exit`. Focus returns to the menu button.
- The close `×` sits exactly where the menu button was, so the thumb does not travel.

### 14.6 Full-page checkout steps and quantity steppers

- **Steps (Tickets → Payment):** full pages do not slide like carousels. The new step's content fades in (`opacity 0 → 1`, `--dur-fast`, `--ease-out`) with no horizontal movement, so browser Back/forward and screen readers stay predictable. The sticky header and bottom bar stay static across steps.
- **Stepper:** the `−`/`+` button scales to 0.97 on press. The quantity digit swaps instantly (no rolling digits: steppers are tapped rapidly). The bottom-bar total crossfades opacity (`--dur-instant`) only when the value changes; tabular digits keep the width fixed so nothing shifts.
- **Tier selection:** selected tier card border/fill change over `--dur-instant`; no movement.
- **Busy buttons:** label swaps to the spinner with an opacity crossfade; button width is fixed so it does not resize. Spinners keep the D-216 reduced-motion fallback (static "Loading…").
- **Hold countdown:** numeric, `linear`, tabular; turns `--warning` under 2 minutes with a text label, no pulsing.

### 14.7 "You're in" confirmation (the delight budget)

Rare, emotional, once per purchase. Timeline:

| Element | Role | Starts | Duration | Motion |
|---|---|---|---|---|
| Success mark circle | Lead | 0ms | 240ms | `scale(0.8) → 1` + fade, `--ease-out` |
| Checkmark stroke | Lead | 160ms | 240ms | `clip-path`/stroke draw, `--ease-out` |
| "You're in" title + lead | Support | 200ms | 240ms | fade + `translateY(8px) → 0` |
| Ticket summary card | Support | 280ms | 240ms | fade + `translateY(8px) → 0` |
| Notes + actions | Support | 320ms | 200ms | fade only |

- Total under ~550ms; every control is clickable from the first frame.
- No confetti, no looping, no sound. Plays once per visit to the confirmation; returning to the page does not replay it.
- Refund / late-payment variants: fade only, no celebration.

### 14.8 "Trusted by" marquee

- Track animates `transform: translateX(0) → translateX(-50%)`, `linear`, ~40s per loop, content duplicated once (`aria-hidden` copy). Only `transform`.
- Edge fade via `mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)`.
- **Pause/stop control (WCAG 2.2.2):** auto-moving content lasting over 5s needs a way to pause it. Add a visually small but 44px pause/play button beside the heading (`aria-pressed`, label "Pause logos" / "Play logos"). Also pause on hover and on focus-within.
- Off-screen: pause with `animation-play-state` when not visible if cheap to detect; otherwise acceptable to keep running since it is transform-only.
- Reduced motion: no animation, static wrapping row.

### 14.9 Event cards, images, skeletons

- **Images:** poster fades in `opacity 0 → 1`, `--dur-base`, `--ease-out`, on load; the frame reserves its aspect ratio so nothing shifts (CLS).
- **Skeletons:** static flat `--bg-soft` bars at the final size (taste-skill app rule, D-216). No shimmer gradient sweep.
- **Lists/grids:** no scroll-triggered reveals and no stagger on browsing lists. They are scrolled and tapped constantly, and hidden-until-visible content risks layout shift and invisible content if script fails.
- **Filter results change:** instant swap; result count announced via `aria-live`.

### 14.10 Scanner verdicts

- Verdict appears **instantly** (≤ `--dur-instant` opacity), full-screen colour + word + icon. Door staff need unmistakable feedback, not choreography.
- No shake, bounce or flash loops. Nothing flashes more than 3 times per second.

### 14.11 Reduced motion, transparency, contrast

```css
@media (prefers-reduced-motion: reduce) {
  /* Components read every duration, distance and scale through tokens, so retuning
     the tokens removes movement. Keeps the repo rule of no !important overrides. */
  :root {
    --dur-instant: 0ms;
    --dur-fast: 0ms;
    --dur-base: 120ms;      /* used for opacity only */
    --dur-sheet: 120ms;
    --dur-exit: 120ms;
    --dur-celebrate: 120ms;
    --press-scale: 1;
    --press-scale-card: 1;
    --enter-rise: 0px;
    --stagger-step: 0ms;
    --sheet-travel: 0%;    /* sheets/menus no longer slide */
    --enter-scale: 1;      /* dialogs/popovers no longer scale */
  }
  /* Keyframed motion is switched off by class, never hidden behind opacity: */
  .marquee-track { animation: none; transform: none; flex-wrap: wrap; justify-content: center; }
  .cf-check-path { animation: none; stroke-dashoffset: 0; clip-path: none; }
  .hm-spin, .sc-spin { animation: none; } /* D-216 static "Loading…" text */
}
html { scroll-behavior: auto; }
@media (prefers-reduced-transparency: reduce) {
  .hm-nav, .ev-float { background: var(--bg-card); backdrop-filter: none; -webkit-backdrop-filter: none; }
}
@media (prefers-contrast: more) {
  .hm-nav, .ev-float { background: var(--bg-card); backdrop-filter: none; box-shadow: inset 0 0 0 1px var(--line-strong); }
}
```

Reduced motion means gentler, not zero: opacity and colour changes that explain state stay; slides, scales, draws, staggers and the marquee go.

### 14.12 Performance rules

- Only `transform`/`opacity` (plus `clip-path` for draws). No animated `box-shadow`; use a static shadow.
- Do not animate inherited CSS variables on containers with many children.
- `will-change` only if a measured 1px shift or dropped frames appear, and only on the animating element.
- `backdrop-filter` blur stays at 12px and is never animated.
- Verify on a mid-range phone, not only desktop emulation.

### 14.13 Deliberately not animated

| Candidate | Why not |
|---|---|
| Category / filter chip taps, tab switches | Used tens of times per visit; instant state is faster |
| Search results updating while typing | High frequency; content the user is reading |
| Scroll-reveal of homepage sections | Decorative, risks hidden content and layout shift |
| Keyboard focus movement | Keyboard actions never animate |
| Page-to-page route transitions | Frequent navigation; native load is faster and safer |
| Scanner verdicts | Must be instant at the door |

---

## 15. Intentional Deviations

These shipped choices differ from Luma frames or from an older line in this file. They are deliberate.

1. **44px controls and 16px inputs.** Luma frames draw some controls at 34px. My Ticket keeps 44×44 px targets and 16px input type so iPhone Safari does not zoom the page on focus (WCAG 2.2 AA, mobile-native). Zoom stays enabled.
2. **Option 1 homepage cards.** Phone Featured is a 240px snap-scroll rail (`scroll-snap-type: x mandatory`). Phone lists use 88px square rows. Desktop grids are 4 columns from 1280px. This supersedes the older “no scroll-snap” note in §5.3 for that Featured rail only.
3. **24px stacked `.os-inline` organiser subfields.** Lineup and dates rows keep 24px-tall inline inputs (still 16px type) so WCAG 2.2 AA 2.5.8 spacing holds and the primary Save CTA stays above the fold on `c1l` (390×1117) and `c1m` (390×1170).
