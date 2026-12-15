# Approved design references (My Ticket)

Source: `design-direction/06-all-screens/figma/all-light.html` (the owner-approved light set), rendered with the same element-screenshot method as `06-all-screens/tools/check-page.mjs` (screenshot of the frame's own `<section id=…>`, so no board background, group heading or frame label).

- Light = the frame exactly as in `figma/all-light.html`.
- Dark = the same frame with the class `theme-dark` added to its `<section>`. That is the design source's own dark switch: in `themed/capture-all.html`, the frames `b1-dk` and `s04-dk` are byte-for-byte `b1` and `s04` plus `theme-dark`. Themed `dark131.css` + `fix127.css` supply the dark tokens. No dark styling was invented. Caveats are listed at the bottom.
- Phone frames: native 390 CSS px wide, deviceScaleFactor 2. Desktop frames: native 1440 CSS px wide, deviceScaleFactor 2. Full frame height (the 06 set uses `tools/fullheight.css`, so sheets are shown at full scroll height).
- Fonts: Inter. The design stack starts with `-apple-system, BlinkMacSystemFont`, and Chrome here loads the Inter webfont from `themed/fonts/fonts.css` for it. CDP `getPlatformFontsForNode` reports Inter for the text in every frame. The only exception is the `▾` in the desktop nav "Accra ▾", which falls back to DejaVu Sans (1 glyph).
- 8 PNGs had 2 extra device px (1 CSS px) of plain background at the bottom from sub-pixel rounding of the element box (s03, s04x, s05c-dt, tw1-dt, light and dark). They were cropped to exactly CSS size × DSF.

| File | Pixel size | CSS viewport | DSF | Kind | Frame label (manifest.json) |
|---|---|---|---|---|---|
| b1-light.png | 780 × 1688 | 390 × 844 | 2 | phone | b1 Event page · calendar, share, save |
| b1-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | b1 Event page · calendar, share, save |
| b1-dt-light.png | 2880 × 6904 | 1440 × 3452 | 2 | desktop | b1-dt Desktop · Event page · calendar, share, save |
| b1-dt-dark.png | 2880 × 6904 | 1440 × 3452 | 2 | desktop | b1-dt Desktop · Event page · calendar, share, save |
| b1s-light.png | 780 × 4420 | 390 × 2210 | 2 | phone | b1s Event page · full scroll: lineup, Good to know, More from organiser (max 4), More like this in Accra (max 6, one labelled Featured) (t127u) |
| b1s-dark.png | 780 × 4420 | 390 × 2210 | 2 | phone | b1s Event page · full scroll: lineup, Good to know, More from organiser (max 4), More like this in Accra (max 6, one labelled Featured) (t127u) |
| b1h-light.png | 780 × 1688 | 390 × 844 | 2 | phone | b1h Event page · back from checkout, tickets still held until the timer ends (t127u F-11) |
| b1h-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | b1h Event page · back from checkout, tickets still held until the timer ends (t127u F-11) |
| b2-light.png | 780 × 2276 | 390 × 1138 | 2 | phone | b2 Add to calendar · from event page or ticket |
| b2-dark.png | 780 × 2276 | 390 × 1138 | 2 | phone | b2 Add to calendar · from event page or ticket |
| b2-dt-light.png | 2880 × 2394 | 1440 × 1197 | 2 | desktop | b2-dt Desktop · Add to calendar · from event page or ticket |
| b2-dt-dark.png | 2880 × 2394 | 1440 × 1197 | 2 | desktop | b2-dt Desktop · Add to calendar · from event page or ticket |
| sp1-light.png | 780 × 1688 | 390 × 844 | 2 | phone | sp1 Sales paused · buyer view on event page |
| sp1-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | sp1 Sales paused · buyer view on event page |
| sp1-dt-light.png | 2880 × 2546 | 1440 × 1273 | 2 | desktop | sp1-dt Desktop · Sales paused · buyer view on event page |
| sp1-dt-dark.png | 2880 × 2546 | 1440 × 1273 | 2 | desktop | sp1-dt Desktop · Sales paused · buyer view on event page |
| s03-light.png | 780 × 1864 | 390 × 932 | 2 | phone | 03 Choose tickets · sheet step 1 (squad tier) |
| s03-dark.png | 780 × 1864 | 390 × 932 | 2 | phone | 03 Choose tickets · sheet step 1 (squad tier) |
| s03-dt-light.png | 2880 × 2202 | 1440 × 1101 | 2 | desktop | s03-dt Desktop · Choose tickets · sheet step 1 (squad tier) |
| s03-dt-dark.png | 2880 × 2202 | 1440 × 1101 | 2 | desktop | s03-dt Desktop · Choose tickets · sheet step 1 (squad tier) |
| s04-light.png | 780 × 2192 | 390 × 1096 | 2 | phone | 04 Checkout · sheet step 2 (MoMo first, guest) |
| s04-dark.png | 780 × 2192 | 390 × 1096 | 2 | phone | 04 Checkout · sheet step 2 (MoMo first, guest) |
| s04-dt-light.png | 2880 × 2490 | 1440 × 1245 | 2 | desktop | s04-dt Desktop · Checkout · sheet step 2 (MoMo first, guest) |
| s04-dt-dark.png | 2880 × 2490 | 1440 × 1245 | 2 | desktop | s04-dt Desktop · Checkout · sheet step 2 (MoMo first, guest) |
| s04b-light.png | 780 × 1688 | 390 × 844 | 2 | phone | 04b Pay by card · Paystack secure popup |
| s04b-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | 04b Pay by card · Paystack secure popup |
| s04b-dt-light.png | 2880 × 2200 | 1440 × 1100 | 2 | desktop | s04b-dt Desktop · Pay by card · Paystack secure popup |
| s04b-dt-dark.png | 2880 × 2200 | 1440 × 1100 | 2 | desktop | s04b-dt Desktop · Pay by card · Paystack secure popup |
| s04c-light.png | 780 × 1688 | 390 × 844 | 2 | phone | s04c Checkout · coupon sheet, applied (from s04 "Have a coupon?") |
| s04c-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | s04c Checkout · coupon sheet, applied (from s04 "Have a coupon?") |
| s04c-dt-light.png | 2880 × 2200 | 1440 × 1100 | 2 | desktop | s04c-dt Desktop · Checkout · coupon sheet, applied (from s04 "Have a coupon?") |
| s04c-dt-dark.png | 2880 × 2200 | 1440 × 1100 | 2 | desktop | s04c-dt Desktop · Checkout · coupon sheet, applied (from s04 "Have a coupon?") |
| s04d-light.png | 780 × 1688 | 390 × 844 | 2 | phone | s04d Checkout · coupon not accepted (wrong, expired, used up) |
| s04d-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | s04d Checkout · coupon not accepted (wrong, expired, used up) |
| s04d-dt-light.png | 2880 × 2042 | 1440 × 1021 | 2 | desktop | s04d-dt Desktop · Checkout · coupon not accepted (wrong, expired, used up) |
| s04d-dt-dark.png | 2880 × 2042 | 1440 × 1021 | 2 | desktop | s04d-dt Desktop · Checkout · coupon not accepted (wrong, expired, used up) |
| s04h-light.png | 780 × 2192 | 390 × 1096 | 2 | phone | s04h Checkout · sales on hold, not charged (017, D-195) · NEW |
| s04h-dark.png | 780 × 2192 | 390 × 1096 | 2 | phone | s04h Checkout · sales on hold, not charged (017, D-195) · NEW |
| s04h-dt-light.png | 2880 × 2360 | 1440 × 1180 | 2 | desktop | s04h-dt Desktop · Checkout · sales on hold, not charged (017, D-195) · NEW |
| s04h-dt-dark.png | 2880 × 2360 | 1440 × 1180 | 2 | desktop | s04h-dt Desktop · Checkout · sales on hold, not charged (017, D-195) · NEW |
| s04x-light.png | 780 × 2192 | 390 × 1096 | 2 | phone | s04x Checkout · organiser at their sales limit, not charged (D-121) |
| s04x-dark.png | 780 × 2192 | 390 × 1096 | 2 | phone | s04x Checkout · organiser at their sales limit, not charged (D-121) |
| s04x-dt-light.png | 2880 × 2360 | 1440 × 1180 | 2 | desktop | s04x-dt Desktop · Checkout · organiser at their sales limit, not charged (D-121) |
| s04x-dt-dark.png | 2880 × 2360 | 1440 × 1180 | 2 | desktop | s04x-dt Desktop · Checkout · organiser at their sales limit, not charged (D-121) |
| s05-light.png | 780 × 1688 | 390 × 844 | 2 | phone | 05 Payment pending · approve on phone |
| s05-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | 05 Payment pending · approve on phone |
| s05-dt-light.png | 2880 × 2142 | 1440 × 1071 | 2 | desktop | s05-dt Desktop · Payment pending · approve on phone |
| s05-dt-dark.png | 2880 × 2142 | 1440 × 1071 | 2 | desktop | s05-dt Desktop · Payment pending · approve on phone |
| s05b-light.png | 780 × 1688 | 390 × 844 | 2 | phone | 05b Payment not approved · error state |
| s05b-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | 05b Payment not approved · error state |
| s05b-dt-light.png | 2880 × 2078 | 1440 × 1039 | 2 | desktop | s05b-dt Desktop · Payment not approved · error state |
| s05b-dt-dark.png | 2880 × 2078 | 1440 × 1039 | 2 | desktop | s05b-dt Desktop · Payment not approved · error state |
| s05c-light.png | 780 × 1688 | 390 × 844 | 2 | phone | s05c Checkout · still checking with MTN (D-110) |
| s05c-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | s05c Checkout · still checking with MTN (D-110) |
| s05c-dt-light.png | 2880 × 1896 | 1440 × 948 | 2 | desktop | s05c-dt Desktop · Checkout · still checking with MTN (D-110) |
| s05c-dt-dark.png | 2880 × 1896 | 1440 × 948 | 2 | desktop | s05c-dt Desktop · Checkout · still checking with MTN (D-110) |
| s05g-light.png | 780 × 1688 | 390 × 844 | 2 | phone | s05g Checkout · payment already open (no second charge, D-110) |
| s05g-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | s05g Checkout · payment already open (no second charge, D-110) |
| s05g-dt-light.png | 2880 × 2200 | 1440 × 1100 | 2 | desktop | s05g-dt Desktop · Checkout · payment already open (no second charge, D-110) |
| s05g-dt-dark.png | 2880 × 2200 | 1440 × 1100 | 2 | desktop | s05g-dt Desktop · Checkout · payment already open (no second charge, D-110) |
| tw1-light.png | 780 × 2192 | 390 × 1096 | 2 | phone | tw1 Hold ending soon · 2 minutes left (over s04, extend once) |
| tw1-dark.png | 780 × 2192 | 390 × 1096 | 2 | phone | tw1 Hold ending soon · 2 minutes left (over s04, extend once) |
| tw1-dt-light.png | 2880 × 2490 | 1440 × 1245 | 2 | desktop | tw1-dt Desktop · Hold ending soon · 2 minutes left (over s04, extend once) |
| tw1-dt-dark.png | 2880 × 2490 | 1440 × 1245 | 2 | desktop | tw1-dt Desktop · Hold ending soon · 2 minutes left (over s04, extend once) |
| tw2-light.png | 780 × 2192 | 390 × 1096 | 2 | phone | tw2 Hold ended · start again |
| tw2-dark.png | 780 × 2192 | 390 × 1096 | 2 | phone | tw2 Hold ended · start again |
| tw2-dt-light.png | 2880 × 2490 | 1440 × 1245 | 2 | desktop | tw2-dt Desktop · Hold ended · start again |
| tw2-dt-dark.png | 2880 × 2490 | 1440 × 1245 | 2 | desktop | tw2-dt Desktop · Hold ended · start again |
| nw2-light.png | 780 × 1688 | 390 × 844 | 2 | phone | nw2 Network error · checkout retry |
| nw2-dark.png | 780 × 1688 | 390 × 844 | 2 | phone | nw2 Network error · checkout retry |
| nw2-dt-light.png | 2880 × 2200 | 1440 × 1100 | 2 | desktop | nw2-dt Desktop · Network error · checkout retry |
| nw2-dt-dark.png | 2880 × 2200 | 1440 × 1100 | 2 | desktop | nw2-dt Desktop · Network error · checkout retry |

## Dark caveats (from the design source, not changed here)

- The dark tokens in themed `dark131.css` are the old warm palette: page `#14110E`, surface `#1C1814`, ink `#F3EDE3`, lines `#3A332B`. The light set was re-themed to neutral greys, but the dark set was not.
- `.btn-primary` in dark is `#111111` background with white text (themed dark131). So the main buttons (Pay, Get tickets, Continue) are black on a dark page and have low contrast. The owner decided (handover §11.4) that buttons are **white in dark mode**. The header "Sell tickets" pill and the tier "Add" pills do turn light (`--ink` = `#F3EDE3`) in dark.
- Links such as "Add" (coupon), "What's included" and "Map" are `#FF8A63` (ember-deep) in dark. In light they are `#111111`.
- The desktop browser-chrome strip (`.chrome`) is hard-coded `#E6E6E6` and stays light in dark.
- Status-bar icons are drawn by `app.js` with fill `#111111`. On s04-type dark frames the signal/wifi/battery icons are dark on dark. This matches the dedicated `s04-dk` frame.
- The Paystack card popup (s04b) stays light in dark. fix127.css says third-party mocks never follow the app theme.

## 023c frames: confirmation, ticket pass, my tickets, wallet (added 14 Dec 2026)

Source: `/cursor/stores/bot/design-source/themed/capture-all.html` (the source the cloud VMs have; identical to the box copy `design-direction/06-all-screens/themed/capture-all.html`). Same method as above: element screenshot of the frame's own `<section id>`, phone 390 CSS px wide, desktop 1440 CSS px wide, `deviceScaleFactor: 2`, full frame height, Inter. CDP `CSS.getPlatformFontsForNode` reported Inter (webfont) for all text in every frame; the only non-Inter glyph is the `▾` in the desktop nav "Accra ▾" (DejaVu Sans, 1 glyph), as in the earlier set.

- The box has no `/etc/fonts/local.conf`, so no font aliases were removed or restored. `-apple-system` maps to Inter here (`/etc/fonts/conf.d/31-sand-box-substitutes.conf`).
- Element screenshots came out 1–2 device px larger than CSS size × 2 from sub-pixel rounding. The extra strip was plain background (or the same as the edge pixel) and was cropped to exactly CSS size × 2, as in the earlier set.
- Dark: frames that are not always-dark use the section plus `theme-dark`. The pass frames `s07`, `s07a`, `mt1`, `s07m` are `always-dark` and keep one look (D-92). `s07-dark.png` is the dedicated `s07-dk` section. `s07a`, `mt1` and `s07m` have no dark variant and are saved without a light/dark suffix (`s07a.png`, `mt1.png`, `s07m.png`).
- Desktop dark twins of the pass (`s07-dt-dark`, `mt1-dt-dark`, `s07m-dt-dark`) were checked by eye: the page and pass stay dark, they do not turn cream, so they are included. In `s07-dark.png` (s07-dk), `s07-dt-dark.png` and `s07m-dt-dark.png` the event title on the pass artwork is partly hidden; in `mt1-dt-dark.png` it is fully visible. Overseer ruling (14 Dec): follow s07's fully visible title in dark too; treat the hidden title as a known difference. The `*-dt-dark` pass files are reference only.
- free and duplicate have no frame anywhere (not in manifest.json or the HTML).
- Prototype chrome in the frames, not to be built: every phone frame draws the iPhone status bar (9:41, signal/wifi/battery). s06, s06a, s06L, s06R, pw1 and pw1a also draw a Safari/Chrome URL bar under it. Every desktop frame draws the browser-chrome strip (traffic lights and URL) above the site header. Desktop footers show a "PLACEHOLDER" tag.

| File | Source section id | Line in capture-all.html | Pixel size | CSS viewport | Kind | How | Frame label |
|---|---|---|---|---|---|---|---|
| a12-dark.png | a12 | 561 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | a12 After paying as a guest · save tickets to an account |
| a12-dt-dark.png | a12-dt | 6301 | 2880 × 2200 | 1440 × 1100 | desktop | section + `theme-dark` | a12-dt Desktop · After paying as a guest · save tickets to an account |
| a12-dt-light.png | a12-dt | 6301 | 2880 × 2200 | 1440 × 1100 | desktop | as designed | a12-dt Desktop · After paying as a guest · save tickets to an account |
| a12-light.png | a12 | 561 | 780 × 1688 | 390 × 844 | phone | as designed | a12 After paying as a guest · save tickets to an account |
| mt1-dt-dark.png | mt1-dt | 5982 | 2880 × 2694 | 1440 × 1347 | desktop | section + `theme-dark` | mt1-dt Desktop · Multi-ticket · one QR per person (2 × GA), swipe |
| mt1-dt-light.png | mt1-dt | 5982 | 2880 × 2694 | 1440 × 1347 | desktop | as designed | mt1-dt Desktop · Multi-ticket · one QR per person (2 × GA), swipe |
| mt1.png | mt1 | 2276 | 780 × 1688 | 390 × 844 | phone | as designed (always-dark pass, one look) | mt1 Multi-ticket · one QR per person (2 × GA), swipe |
| mt2-dark.png | mt2 | 2289 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | mt2 Multi-ticket · Crew of 4, send each friend their own |
| mt2-dt-dark.png | mt2-dt | 5999 | 2880 × 2380 | 1440 × 1190 | desktop | section + `theme-dark` | mt2-dt Desktop · Multi-ticket · Crew of 4, send each friend their own |
| mt2-dt-light.png | mt2-dt | 5999 | 2880 × 2380 | 1440 × 1190 | desktop | as designed | mt2-dt Desktop · Multi-ticket · Crew of 4, send each friend their own |
| mt2-light.png | mt2 | 2289 | 780 × 1688 | 390 × 844 | phone | as designed | mt2 Multi-ticket · Crew of 4, send each friend their own |
| pw1-dark.png | pw1 | 2309 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | pw1 Add to Home Screen tip · iPhone Safari (after first ticket) |
| pw1-light.png | pw1 | 2309 | 780 × 1688 | 390 × 844 | phone | as designed | pw1 Add to Home Screen tip · iPhone Safari (after first ticket) |
| pw1a-dark.png | pw1a | 3828 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | pw1a Add to Home Screen tip · Android Chrome (after first ticket) (t127u K-04) |
| pw1a-light.png | pw1a | 3828 | 780 × 1688 | 390 × 844 | phone | as designed | pw1a Add to Home Screen tip · Android Chrome (after first ticket) (t127u K-04) |
| s06-dark.png | s06 | 1443 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | 06 Payment confirmed · iPhone (Android: s06a) |
| s06-dt-dark.png | s06-dt | 6470 | 2880 × 2056 | 1440 × 1028 | desktop | section + `theme-dark` | s06-dt Desktop · Payment confirmed · iPhone (Android: s06a) |
| s06-dt-light.png | s06-dt | 6470 | 2880 × 2056 | 1440 × 1028 | desktop | as designed | s06-dt Desktop · Payment confirmed · iPhone (Android: s06a) |
| s06-light.png | s06 | 1443 | 780 × 1688 | 390 × 844 | phone | as designed | 06 Payment confirmed · iPhone (Android: s06a) |
| s06a-dark.png | s06a | 1466 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | s06a Payment confirmed · Android (Add to Google Wallet → gw1) (t127u F-04) |
| s06a-light.png | s06a | 1466 | 780 × 1688 | 390 × 844 | phone | as designed | s06a Payment confirmed · Android (Add to Google Wallet → gw1) (t127u F-04) |
| s06L-dark.png | s06L | 3872 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | s06L Paid · MoMo approval came late, tickets left (D-110) |
| s06L-dt-dark.png | s06L-dt | 6696 | 2880 × 1908 | 1440 × 954 | desktop | section + `theme-dark` | s06L-dt Desktop · Paid · MoMo approval came late, tickets left (D-110) |
| s06L-dt-light.png | s06L-dt | 6696 | 2880 × 1908 | 1440 × 954 | desktop | as designed | s06L-dt Desktop · Paid · MoMo approval came late, tickets left (D-110) |
| s06L-light.png | s06L | 3872 | 780 × 1688 | 390 × 844 | phone | as designed | s06L Paid · MoMo approval came late, tickets left (D-110) |
| s06R-dark.png | s06R | 3877 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | s06R Paid too late · sold out · ticket price refunded (D-110, D-122) |
| s06R-dt-dark.png | s06R-dt | 6709 | 2880 × 1936 | 1440 × 968 | desktop | section + `theme-dark` | s06R-dt Desktop · Paid too late · sold out · ticket price refunded (D-110, D-122) |
| s06R-dt-light.png | s06R-dt | 6709 | 2880 × 1936 | 1440 × 968 | desktop | as designed | s06R-dt Desktop · Paid too late · sold out · ticket price refunded (D-110, D-122) |
| s06R-light.png | s06R | 3877 | 780 × 1688 | 390 × 844 | phone | as designed | s06R Paid too late · sold out · ticket price refunded (D-110, D-122) |
| s07-dark.png | s07-dk | 3375 | 780 × 1688 | 390 × 844 | phone | dedicated dark frame `s07-dk` (as drawn) | s07 dark (dedicated s07-dk frame) |
| s07-dt-dark.png | s07-dt | 5850 | 2880 × 2974 | 1440 × 1487 | desktop | section + `theme-dark` | s07-dt Desktop · Live ticket · rotating QR · iPhone (Android: s07a) |
| s07-dt-light.png | s07-dt | 5850 | 2880 × 2974 | 1440 × 1487 | desktop | as designed | s07-dt Desktop · Live ticket · rotating QR · iPhone (Android: s07a) |
| s07-light.png | s07 | 1491 | 780 × 1688 | 390 × 844 | phone | as designed (always-dark pass) | 07 Live ticket · rotating QR · iPhone (Android: s07a) |
| s07a.png | s07a | 1524 | 780 × 1688 | 390 × 844 | phone | as designed (always-dark pass, one look) | s07a Live ticket · Android (Add to Google Wallet → gw1) (t127u F-04) |
| s07m-dt-dark.png | s07m-dt | 6213 | 2880 × 3010 | 1440 × 1505 | desktop | section + `theme-dark` | s07m-dt Desktop · Live ticket · weekend pass, no Wallet backup (D-113) |
| s07m-dt-light.png | s07m-dt | 6213 | 2880 × 3010 | 1440 × 1505 | desktop | as designed | s07m-dt Desktop · Live ticket · weekend pass, no Wallet backup (D-113) |
| s07m.png | s07m | 3980 | 780 × 1688 | 390 × 844 | phone | as designed (always-dark pass, one look) | s07m Live ticket · weekend pass, no Wallet backup (D-113) |
| tk1-dark.png | tk1 | 3133 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | tk1 Ticket · sending closed (s07) |
| tk1-dt-dark.png | tk1-dt | 6135 | 2880 × 1940 | 1440 × 970 | desktop | section + `theme-dark` | tk1-dt Desktop · Ticket · sending closed (s07) |
| tk1-dt-light.png | tk1-dt | 6135 | 2880 × 1940 | 1440 × 970 | desktop | as designed | tk1-dt Desktop · Ticket · sending closed (s07) |
| tk1-light.png | tk1 | 3133 | 780 × 1688 | 390 × 844 | phone | as designed | tk1 Ticket · sending closed (s07) |
| tk2-dark.png | tk2 | 3138 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | tk2 Ticket · sent to someone else (s07) |
| tk2-dt-dark.png | tk2-dt | 6148 | 2880 × 1940 | 1440 × 970 | desktop | section + `theme-dark` | tk2-dt Desktop · Ticket · sent to someone else (s07) |
| tk2-dt-light.png | tk2-dt | 6148 | 2880 × 1940 | 1440 × 970 | desktop | as designed | tk2-dt Desktop · Ticket · sent to someone else (s07) |
| tk2-light.png | tk2 | 3138 | 780 × 1688 | 390 × 844 | phone | as designed | tk2 Ticket · sent to someone else (s07) |
| tk3-dark.png | tk3 | 3143 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | tk3 Ticket · refunded or event cancelled (s07) |
| tk3-dt-dark.png | tk3-dt | 6161 | 2880 × 2068 | 1440 × 1034 | desktop | section + `theme-dark` | tk3-dt Desktop · Ticket · refunded or event cancelled (s07) |
| tk3-dt-light.png | tk3-dt | 6161 | 2880 × 2068 | 1440 × 1034 | desktop | as designed | tk3-dt Desktop · Ticket · refunded or event cancelled (s07) |
| tk3-light.png | tk3 | 3143 | 780 × 1688 | 390 × 844 | phone | as designed | tk3 Ticket · refunded or event cancelled (s07) |
| tk4-dark.png | tk4 | 3148 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | tk4 Ticket · event ended (s07) |
| tk4-dt-dark.png | tk4-dt | 6174 | 2880 × 2068 | 1440 × 1034 | desktop | section + `theme-dark` | tk4-dt Desktop · Ticket · event ended (s07) |
| tk4-dt-light.png | tk4-dt | 6174 | 2880 × 2068 | 1440 × 1034 | desktop | as designed | tk4-dt Desktop · Ticket · event ended (s07) |
| tk4-light.png | tk4 | 3148 | 780 × 1688 | 390 × 844 | phone | as designed | tk4 Ticket · event ended (s07) |
| tk5-dark.png | tk5 | 3153 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | tk5 My tickets · mixed states (mt1) |
| tk5-dt-dark.png | tk5-dt | 6187 | 2880 × 2038 | 1440 × 1019 | desktop | section + `theme-dark` | tk5-dt Desktop · My tickets · mixed states (mt1) |
| tk5-dt-light.png | tk5-dt | 6187 | 2880 × 2038 | 1440 × 1019 | desktop | as designed | tk5-dt Desktop · My tickets · mixed states (mt1) |
| tk5-light.png | tk5 | 3153 | 780 × 1688 | 390 × 844 | phone | as designed | tk5 My tickets · mixed states (mt1) |
| tk6-dark.png | tk6 | 3158 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | tk6 Ticket · open once with signal (offline, never opened) |
| tk6-dt-dark.png | tk6-dt | 6200 | 2880 × 2108 | 1440 × 1054 | desktop | section + `theme-dark` | tk6-dt Desktop · Ticket · open once with signal (offline, never opened) |
| tk6-dt-light.png | tk6-dt | 6200 | 2880 × 2108 | 1440 × 1054 | desktop | as designed | tk6-dt Desktop · Ticket · open once with signal (offline, never opened) |
| tk6-light.png | tk6 | 3158 | 780 × 1688 | 390 × 844 | phone | as designed | tk6 Ticket · open once with signal (offline, never opened) |
| tk7-dark.png | tk7 | 4191 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | tk7 Ticket · event cancelled, refund in progress (refund safety stop, D-130) |
| tk7-dt-dark.png | tk7-dt | 6285 | 2880 × 2074 | 1440 × 1037 | desktop | section + `theme-dark` | tk7-dt Desktop · Ticket · event cancelled, refund in progress (refund safety stop, D-130) |
| tk7-dt-light.png | tk7-dt | 6285 | 2880 × 2074 | 1440 × 1037 | desktop | as designed | tk7-dt Desktop · Ticket · event cancelled, refund in progress (refund safety stop, D-130) |
| tk7-light.png | tk7 | 4191 | 780 × 1688 | 390 × 844 | phone | as designed | tk7 Ticket · event cancelled, refund in progress (refund safety stop, D-130) |
| w1-dark.png | w1 | 1169 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | w1 Add to Apple Wallet · iPhone · backup pass explainer (from ticket s07 or s06) |
| w1-dt-dark.png | w1-dt | 5739 | 2880 × 2200 | 1440 × 1100 | desktop | section + `theme-dark` | w1-dt Desktop · Add to Apple Wallet · iPhone · backup pass explainer (from ticket s07 or s06) |
| w1-dt-light.png | w1-dt | 5739 | 2880 × 2200 | 1440 × 1100 | desktop | as designed | w1-dt Desktop · Add to Apple Wallet · iPhone · backup pass explainer (from ticket s07 or s06) |
| w1-light.png | w1 | 1169 | 780 × 1688 | 390 × 844 | phone | as designed | w1 Add to Apple Wallet · iPhone · backup pass explainer (from ticket s07 or s06) |
| w1a-dark.png | w1a | 1177 | 780 × 1688 | 390 × 844 | phone | section + `theme-dark` | w1a Add to Google Wallet · backup pass explainer, Android (t127u F-04) |
| w1a-light.png | w1a | 1177 | 780 × 1688 | 390 × 844 | phone | as designed | w1a Add to Google Wallet · backup pass explainer, Android (t127u F-04) |
