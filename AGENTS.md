# My Ticket standing rules

Approved frames in `design/approved/` are the spec. Frames beat `docs/DECISIONS.md` (D-228). `docs/DECISIONS.md` beats skills. When a skill conflicts with a frame or a decision, follow the frame or the decision and say so.

Every screen works from 320 to 1920 wide, including 1024×600, in light and dark. No horizontal scroll. A sticky or fixed bar must not cover text or a primary action. Check at 0, 25, 50, 75, and 100 percent of scroll. Ticket screens keep the site header in normal flow so it cannot cover the pass or the primary action.

In dark mode a main primary is a light fill with dark text. Black primaries stay where the frames draw them: s06L, s06R, duplicate, and the tk screens. s06 keeps the cream secondary `#f3ede3` on `#14110e`.

Environment names are `MYTICKET_*` only. Never read `PAYSTACK_*`, `WHATSAPP_*`, or `META_*`, and never use SokoChat keys. CI `env-names` fails on the forbidden prefixes. Never touch Supabase production. Staging only. `PAYOUT_RELEASE_ENABLED` stays off. Cloudflare stays on the free plan.

Never push or merge directly to `main` or `build/001-foundations`. All PRs target `staging`.

Read the runtime environment through `appEnvironment()` in `src/lib/runtime-env.ts`. Do not branch on raw `process.env.ENVIRONMENT` or `NODE_ENV`. Unset or unknown values fail closed as `production`.

Wrap nullable Postgres RPC arguments with `asSqlRpcOptional`. Do not pass bare SQL `null` through generated RPC types.

Paystack live secrets (`sk_live_`) are allowed only when `appEnvironment() === "production"` and `MYTICKET_PAYSTACK_ALLOW_LIVE=true`. Staging stays `sk_test_` only.

Paystack webhooks drop the `inbox_events` row and return `503` on transient verify, `mark_order_paid`, or `mark_featured_paid` failures so Paystack can retry. If the inbox delete itself fails, log `inbox_drop_failed` and return `500`. Never swallow those errors into `200`.

`SECURITY DEFINER` RPCs must `SET search_path = ''`. Revoke `EXECUTE` from `PUBLIC` and `anon` on privileged `SECURITY DEFINER` RPCs. Keep explicit buyer/token RPCs callable, and keep organizer RPCs such as `cancel_event` granted to `authenticated` as intended. pgTAP covers both the allowed roles and the denied roles.

Never put bearer secrets or Ed25519 private keys in URL query strings. Ticket passes use `POST` plus an `HttpOnly; SameSite=Lax` signed session cookie.

Rate limits use `public.bump_rate_limit` as one atomic Postgres upsert. Key both the verified identifier and a 4× Ghana carrier NAT IP ceiling. A limited request returns HTTP `429` with integer `Retry-After`. Do not key a pass limit on an unverified cookie.

WhatsApp `memoryEvents()` fixtures stay in local preview only. Staging and production catalogue misses return an empty list. Graph API timeouts and network errors are retryable `graph_fetch` failures with backoff; leave the outbox row pending. Outside local preview, a missing `MYTICKET_WHATSAPP_CHARGE_EMAIL` fails closed.

Gate QR and backup-code scans record the verified ticket `token`, never a shared holder name. Organiser poster upload accepts JPEG, PNG, or WebP magic bytes, allows Safari empty `File.type`, and rejects empty files and files over 5 MB.

Keep `npm audit --omit=dev --audit-level=high` green. Pin CVE overrides instead of skipping the audit gate.

Skills are a guide, not a rulebook. Flag a conflict instead of silently following the skill.

Reports list the skills used, one line each. Proof is step-by-step screenshots, side-by-sides, and command output with exit codes. Never video. Reproduce a bug, with before and after shots, before fixing it.

Do not pad a height to force a fit. `home.css` loads after `ticket.css`. A ticket rule that must survive that order includes `.hm-root` in the selector.

D1/D2 recurring patterns: keep Luma tokens in `src/styles/tokens.css`. Homepage D1 surface tokens (`--bg-page`, `--hero-wash`, and the `--hm-*` aliases that point at them) apply on `.hm-root.hm-home` only. Bare `.hm-root` keeps the shared shell and must not remap those homepage tokens. `.hm-root a { color: inherit; font-weight: inherit; text-decoration: none; }` beats a lone `a` rule, so restore link colour and weight on the more specific class (`.hm-root a.hm-btn`, `.hm-root .tk-help a`). Option 1 homepage Featured uses a 240px snap-scroll rail; that supersedes the older “do not bring back scroll-snap” note for this rail only.

Static check invariants, run by `npm run lint` and `npm run check:suppressions`: every `next/image` `<Image>` in `src/` sets `unoptimized`; CSS rules that target `input`, `select`, or `textarea` keep `font-size` at least `16px` (checkbox, radio, and hidden inputs may be smaller); bare `.hm-root` does not override homepage-only D1 tokens outside `tokens.css` and `.hm-root.hm-home`; every new `scripts/suppressions-allowlist.txt` row needs `until: YYYY-MM-DD`, and expired rows fail. Grandfathered Wave 2 rows without `until:` expire on 2027-12-31.

Side-by-sides: `npm run sbs -- --ids s06,tk5-dt --themes light,dark`. The frame map is `design/frame-map.json`. Approved PNGs are `design/approved/`. Output is `artifacts/sbs/`.

## Waves 1–4 invariants

- Stacked sheet, picker, and radio options keep an 8–10px gap and at least a 48px tap target. A selected option uses a brand-tinted surface and brand ring, never a solid white pill with a bare dot in dark mode. On "Report this event", do not restyle the submit area; only the option list and focus rings.
- A focused input, textarea, or select shows one focus ring. If a wrapper or label draws `:focus-within`, the inner control must not also draw `:focus` or `:focus-visible` (include `textarea` and `select`, not only `input`).
- `DocumentTitleGuard` keeps the previous document title during client navigation so the tab does not flash empty.
- The homepage nav stays a solid page-coloured bar with no gradient. The homepage hero (`.hm-root.hm-home .hm-hero`) is the solid page background in light and dark, with no gradient wash and no grain overlay. Keep short-phone and landscape hero padding compact enough that Explore stays at least 8px above the consent banner, and keep at least 16px between the hero top and the heading on short landscape phones.
- Public, account, and help pages share `SiteFooter` (`.hm-foot`). City names such as Tema and Takoradi must stay fully visible and clear of the cookie banner.
- System dark mode (`prefers-color-scheme: dark` without `data-theme="light"`) must set public-info text tokens, not only the page background. Dark page backgrounds are `#151515`.
- `/help` and `/auth/passkey` each expose one `h1`. Header search (`.hm-search`) and the password visibility toggle (`.af-eye`) are at least 44×44.
