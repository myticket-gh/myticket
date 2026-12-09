# v14 homepage: owner-approved design reference (step 020)

This folder is a reference for the homepage build. It is **not** app code. Nothing here is served by the site.

The 3D images in `assets/3d/owner/` were created by the owner (Outer Space) for My Ticket.

## How to view the approved homepage

Open `index-v3.html` with **`?hero=h`** in the URL, for example:

- `index-v3.html?hero=h` (light, signed out)
- `index-v3.html?hero=h&theme=dark`
- `index-v3.html?hero=h&signed=1` (shows "Your ticket" in the nav)

**Important:** the prototype's default hero (no `?hero=` param) is hero **D**, not H. The approved hero is **H**, so always add `?hero=h`.
The sell band needs no param: option **A (spinning rings)** is the default.

## Owner's choices (handover-screens.md, section 11, 2026-12-08 19:49 Accra)

1. **Hero: H.** The Fluz-style green-to-blue (periwinkle) panel with the owner's 3D objects. This replaces the earlier posh.vip note.
2. **Sell band: A, spinning rings.**
3. **Motion allowed: the spinning rings and the sheets sliding in, only.**
   **The nav hide-on-scroll behaviour in this prototype is NOT approved and must not be built.** (The prototype still contains it: see the `nav-hidden` class and the scroll listener marked "Nav: hides on scroll down". Leave it out of the build.) No other motion.
   Under `prefers-reduced-motion`, nothing moves.
4. **Buttons: black in light mode, white in dark mode.** Ember orange is retired.
5. New design decisions go into DECISIONS.md (D-198 onward) as part of the homepage build PR.
6. **Data: labelled Example events only.** No backend or migration step.

## Files

Paths below are relative to this folder. "Box source" is where the file was copied from on the design box, under `/workspace/my-ticket/design-direction/05-homepage/`.

| File | Box source | What it is |
|---|---|---|
| `index-v3.html` | `index-v3.html` (8 Dec 15:23) | The latest homepage prototype, unchanged. CSS and JS are inline, so it loads no separate CSS or JS files. Contains hero variants D, E, F, G and H and sell options A, B, C, D, halftone, halftone2 and preview, switched by URL params. Use `?hero=h`; ignore the other variants. |
| `assets/3d/owner/disco.png` | `assets/3d/owner/disco.png` | Owner's 3D object (disco ball), used by hero H |
| `assets/3d/owner/headphones.png` | `assets/3d/owner/headphones.png` | Owner's 3D object, used by hero H |
| `assets/3d/owner/note.png` | `assets/3d/owner/note.png` | Owner's 3D object, used by hero H |
| `assets/3d/owner/pass.png` | `assets/3d/owner/pass.png` | Owner's 3D object, used by hero H |
| `assets/3d/owner/speaker.png` | `assets/3d/owner/speaker.png` | Owner's 3D object, used by hero H |
| `assets/3d/owner/vinyl.png` | `assets/3d/owner/vinyl.png` | Owner's 3D object, used by hero H |
| `assets/3d/owner/vip.png` | `assets/3d/owner/vip.png` | Owner's 3D object (VIP ticket), used by hero H |
| `assets/3d/owner/wristband.png` | `assets/3d/owner/wristband.png` | Owner's 3D object, used by hero H |
| `img/p01.jpg` … `img/p14.jpg` | `img/p01.jpg` … `img/p14.jpg` | Generated placeholder posters (800x800), Example content |
| `img/p01-s.jpg` … `img/p14-s.jpg` | `img/p01-s.jpg` … `img/p14-s.jpg` | Small versions (240x240) of the same posters, used in the sell rings and older hero layers |
| `fonts/inter-latin.woff2` | `fonts/inter-latin.woff2` | Inter (latin), preloaded by the prototype. Font stack is system font, then Inter. |
| `fonts/inter-latin-ext.woff2` | `fonts/inter-latin-ext.woff2` | Inter (latin-ext, for ɛ ɔ) |
| `reference/chat-v3-r11/hero-h-phone-light.jpg` | `chat-v3/r11/hero-h-phone-light.jpg` | Reviewer reference render: hero H, phone 390, light |
| `reference/chat-v3-r11/hero-h-phone-dark.jpg` | `chat-v3/r11/hero-h-phone-dark.jpg` | Reviewer reference render: hero H, phone 390, dark |
| `reference/chat-v3-r11/hero-h-desktop-light.jpg` | `chat-v3/r11/hero-h-desktop-light.jpg` | Reviewer reference render: hero H, desktop 1440, light |
| `reference/chat-v3-r11/hero-h-desktop-dark.jpg` | `chat-v3/r11/hero-h-desktop-dark.jpg` | Reviewer reference render: hero H, desktop 1440, dark |

All paths inside `index-v3.html` (`assets/3d/owner/…`, `img/…`, `fonts/…`) are relative and resolve inside this folder as they are, so no paths were rewritten and no file was changed or re-encoded.

## Left out on purpose

- `chat-v3/r11/compare-phone.jpg` and `compare-desktop.jpg`: side-by-side images that include screenshots of another company's site (Fluz), so they are not committed.
- The other hero variants as separate files, sell options B, C, D, halftone, halftone2 and preview as separate files or screenshots, `assets/3d/_standin/`, `assets/3d/owner-src/` (6 to 7 MB originals), older `index.html` / `index-v2.html`, raw crawl material, build and capture tools, motion frame captures.

## References

Links only. This repo is public, so no third-party screenshots are stored here.

- [Fluz](https://fluz.app/us/personal) (https://fluz.app/us/personal): hero H. The green-to-blue panel, and the 3D object positions and sizes.
- [Luma](https://luma.com) (https://luma.com): the one clean font, and the wide tablet and desktop layout (D-67). The main guide for the event page, lists and organiser screens. Category cards: [Browse by Category](https://luma.com/discover) (https://luma.com/discover).
- [Partiful](https://partiful.com) (https://partiful.com): backgrounds #F7F7F7 light and #111111 dark, the floating rounded nav, and the sell-band rings.
- [Posh](https://posh.vip/platform) (https://posh.vip/platform): an earlier hero direction, superseded by Fluz hero H. Context only.

## References · secondary (Ghana)

Local context only: how people buy (MoMo, USSD and WhatsApp), checkout steps, price and fee wording, event types and cities. Not a visual-style guide.

- [eGotickets](https://egotickets.com) (https://egotickets.com): Ghana's largest; MoMo-app listing, "Where Ghana goes out", one search card. Its layout overflows at 320px, so don't copy it.
- [Ayatickets](https://ayatickets.com/en) (https://ayatickets.com/en): sells by MoMo, card, USSD and WhatsApp.
