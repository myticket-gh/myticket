# 023c handover: confirmation and ticket pass

PR #38 merged as `0440804` into `build/001-foundations`. Branch `build/023c-confirmation-pass`, head `b842878`. Frames beat `DECISIONS.md`, which beats skills (D-228). Source is `/cursor/stores/bot/design-source/themed/` (`capture-all.html`, `styles.css`, `v4.css`, `v5.css`, `dark131.css`, `fix127.css`, `theme-light.css`). Do not edit `/cursor/stores/bot/approved-refs/`. Shots are in `/cursor/stores/bot/sbs-023c/`.

## 1. Side-by-side recipe

Serve the production build from `/agent/repos/myticket`. After `next build`, `next dev` 404s assets. Do not measure it.

```bash
npm run build
env -u SUPABASE_SERVICE_ROLE_KEY -u MYTICKET_PAYSTACK_SECRET_KEY -u TURNSTILE_SECRET_KEY \
  ENVIRONMENT=local npx next start -p 3124
```

Fonts, screenshot browser only. Copy `/etc/fonts/local.conf` to `/tmp/fonts-local.conf.023c-before`. Delete the `<match>` blocks for `-apple-system` and `BlinkMacSystemFont`. Write that file as the user (sudo cannot write `/tmp`), `sudo cp` it over `/etc/fonts/local.conf`, then `sudo fc-cache -f`. `grep -cE 'apple-system|BlinkMacSystemFont' /etc/fonts/local.conf` is 0 during shots and 2 after the backup is restored. Do not set `FONTCONFIG_FILE`. CDP `CSS.getPlatformFontsForNode` on `h1, .pass-poster-title, .cf-title` should be `Inter` / `Inter-Regular`.

Playwright from `createRequire("<repo>/package.json")` of `@playwright/test`, Chromium, `deviceScaleFactor: 2`, one context per theme with matching `colorScheme`. Init script:

```js
localStorage.setItem("myticket_consent", "declined");
localStorage.setItem("myticket-appearance", theme); // "light" | "dark"
document.documentElement.setAttribute("data-theme", theme);
```

`goto` with `networkidle`. Wait for fonts, images, and `.qr-plate svg` when present. From width 1024 on `/s06`, `/s06L`, `/s06a`, `/w1`, and `/w1a`, wait for `Send the Wallet pass to my phone` (it is set in `useEffect`). Remove `nextjs-portal`, `[data-nextjs-toast]`, and `[data-next-badge-root]`, then blur the active element. Shoot the viewport. If `scrollHeight > innerHeight + 2`, also save `full-<id>-<theme>.png`. Compose:

```bash
python3 /cursor/stores/bot/approved-refs/side-by-side.py \
  approved.png build.png /cursor/stores/bot/sbs-023c/sbs-<id>-<theme>.png
```

`side-by-side.py` does not crop. It scales the build to the approved width, pads both halves to one height, and captions them. Pass screens use the light PNG for both themes. `s07-dark.png` is reference only. Free and duplicate are build-only: `build-<id>-<w>x<h>-<theme>.png`. `SBS_ONLY=id,id` limits a rerun. The driver `/tmp/sbs-023c.mjs` is not in the repo.

## 2. Frame to route

Previews are `http://127.0.0.1:3124/preview/g1/<id>` (`src/lib/tickets/buyer-preview.ts`). Desktop uses the same route. Live confirmation is `/c/{reference}`, the ticket `/c/{reference}/ticket`, a token pass `/pass/{token}`. `/tickets/example` must not say Example. `mt1?count=3` is the switcher. These ids are not in `CHECKOUT_PREVIEW_IDS`.

| Frame | Route | Viewport | Approved file |
|---|---|---|---|
| s06, s06a, s06L, s06R | `/preview/g1/<id>` | 390×844 | `<id>-light.png`, `<id>-dark.png` |
| s06-dt / s06L-dt / s06R-dt | same | 1440×1028 / 954 / 968 | same pair |
| free, duplicate | `/preview/g1/free`, `/duplicate` | 390×844 and 1440×900 | none |
| pw1, pw1a | `/preview/g1/pw1`, `pw1a` | 390×844 | `<id>-light.png`, `<id>-dark.png` |
| a12, a12-dt | `/preview/g1/a12` | 390×844, 1440×1100 | `a12-*.png` |
| s07, s07a, mt1, s07m | `/preview/g1/<id>` | 390×844 | light file for both themes (`s07a.png`, `mt1.png`, `s07m.png`) |
| s07-dt, mt1-dt, s07m-dt | same | 1440×1487, 1347, 1505 | `*-dt-light.png` for both themes |
| mt2, mt2-dt | `/preview/g1/mt2` | 390×844, 1440×1190 | `mt2-*.png`, `mt2-dt-*.png` |
| tk1–tk7 and tkN-dt | `/preview/g1/tkN` | 390×844; dt 1440×970 (tk1–2), 1034 (tk3–4), 1019/1054/1037 (tk5–7) | `tkN-*.png`, `tkN-dt-*.png` |
| w1, w1-dt | `/preview/g1/w1` | 390×844, 1440×1100 | `w1-*.png`, `w1-dt-*.png` |
| w1a | `/preview/g1/w1a` | 390×844 only | `w1a-*.png` |

## 3. Repeated review failures

Each round was a computed value off the frame, then a stale shot. r1: dark check `#0E5A3A` not `#3FB27F`, card padding 12px and a 1px line, tk5 posters all ember, extra Help centre line. r2: JetBrains amounts, title weight 800, QR plate, wrapping wallet label, header over the action at 1024×600. r3: quiet wallet label wrapped, receipt still mono, dimmed posters not opacity 0.45. r4: ticket pages full-bleed with a 17px title, a hugging segment pill, a12 and w1 as sheets, mt2 one column, duplicate still "Join the waitlist". r5: desktop wallet sentence, "this device" versus "this phone", fee weight 800 not 400.

Assert in the browser: `.sc-money` is the body face, fee weight 400 and ticket price 800, dimmed thumb opacity 0.45, desktop `.tk-page` width 760, selected tab half the track, a12/w1 dialogs top 150 and width 560 from 1024px, mt2 two columns, and the exact string per breakpoint. Horizontal scroll is `scrollWidth - clientWidth` at the 19 sizes in `e2e/buyer-pass.spec.ts`. Sticky cover is the header rectangle meeting the action at 0/25/50/75/100 percent scroll. Off-palette is a computed colour outside the frame tokens. A dark white-primary check must allow s06's cream secondary (`#f3ede3` on `#14110e`) and the black primaries on s06L, s06R, and tk.

## 4. Leftovers and pitfalls

The footer is the real home footer, not the frame's black prototype footer. Live `late_refund` omits fee rows when the API has no split; the preview shows GH¢ 250.00 and GH¢ 21.80. Confirmation header is `position: static` from 768px (`.hm-root:has(.cf-page) > header.hm-nav-wrap`). Pass and ticket pages keep the sticky header. The QR countdown and backup code still use JetBrains Mono. Desktop tk2 and tk6 still say "this phone"; r5 changed only the tk5 sentence.

`home.css` loads after `ticket.css`. `.hm-root p { margin: 0 }` wipes `.tk-note`, and `.hm-root button` beats `.tk-tabs button`. Put `.hm-root` on restored rules; `.hm-root button.cf-btn` wins. Pass pages force a light shell in both themes. `--mono` stays the body face in dark. The 40px tab is the frame. Do not pad heights or add scroll-snap. WebKit e2e is an iPhone, so dismiss the home-screen tip and query the switcher as a tab. Keep the D-172 hold stub.

## 5. Skills

- verification-before-completion: no pass claim without a fresh command, its full output, and the exit code, before each measurement, axe run, overflow run, and CI report.
