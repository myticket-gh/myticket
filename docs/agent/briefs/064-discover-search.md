# 064: Discover and search (host profile, category page, search results, no results, offline banner, loading skeleton)

Repo myticket-gh/myticket. Branch `build/064-discover-search`, off `build/001-foundations` (4184512, after PR #47). One PR into `build/001-foundations`. Do not merge it, and do not apply migrations to any hosted database. I review and merge.

Read first: `AGENTS.md`, `design/approved/INDEX.md`, `design/frame-map.json`, `docs/DECISIONS.md`.

## Scope

Build the host profile, the category page, search results, search with no results, the Discover offline banner and the Discover loading skeleton, matching the approved frames exactly. The approved frames are the spec, followed exactly (D-228). In scope: 12 frame ids.

Not in this batch: the built homepage screens (d1, o1, b12, es3), o2 interests (deferred, D-48), 063a and 063b.

## Frames

Approved PNGs are in `design/approved/` on this branch, as `<id>-light.png` and `<id>-dark.png`. Each frame is built in light and dark.

| Frame | What | CSS height: phone / desktop | Preview | Planned live route |
|---|---|---|---|---|
| b10, b10-dt | Host profile · upcoming and past (no Follow at launch) | 844 / 1361 | /preview/g1/b10 | /hosts/[slug] |
| b11, b11-dt | Category page · Music in Accra, with filters | 844 / 1454 | /preview/g1/b11 | /search?category=music&city=accra |
| sr1, sr1-dt | Search results · all-in prices with decimals | 844 / 1421 | /preview/g1/sr1 | /search?q=afrobeats |
| sr2, sr2-dt | Search · no results (try another city or date) | 844 / 1418 | /preview/g1/sr2 | /search?q=jazz brunch (no results) |
| nw1, nw1-dt | Offline banner · Discover (cached) | 844 / 1418 | /preview/g1/nw1 | / (offline, cached) |
| sk1, sk1-dt | Loading skeleton · Discover | 844 / 1413 | /preview/g1/sk1 | / (loading), or src/app/loading.tsx / search/loading.tsx |

No `-dk` copy exists in this group. The planned rows are already in `design/frame-map.json` and `scripts/sbs/frames.json`. Create the `/preview/g1/<id>` previews with the sample data drawn in the frames, then build the live routes. Keep `route` on the preview; drop `planned` once it renders the built screen, and report each live route. If you choose another live route, say so and update `liveRoute` in both files.

Phone frames have no global site header; show only the top bar each frame draws. Desktop frames show `SiteHeader` and `SiteFooter`; keep both untouched (header search holds the query on /search, D-90). Do not build the prototype browser strip or status bar.

## Data and backend

- The homepage listing uses the D-204 example event set (`src/lib/events/home.ts`), which carries city, category, venue, poster and price. Use that same set, plus the existing staging/seed events, for listings in this batch, so the Discover family stays consistent.
- Search must filter for real: `/search?q=` shows a "Page not found" screen today. Replace it with sr1 results for the query and sr2 when nothing matches. Match title, venue, host and category. Filters narrow results as drawn.
- The `events` table has no city or category column, and `organizers` is readable only by its members. Prefer server-side filtering over the listing set and public event data you can already read. If a tiny read-only index or RPC is genuinely required, write `supabase/migrations/20261216000500_discover_search.sql` (read-only, security definer with `search_path = ''`, revoked from `public`), add DB tests, and do NOT apply it. Do not add write paths. 20261216000300 and 20261216000400 belong to 063a and 063b.
- All-in prices with decimals on every card, "Prices include all fees" where drawn (D-94). No Follow button and no follower counts (D-48).
- nw1: show the banner when the browser is offline and keep the cached Discover content, as drawn. sk1: static skeleton blocks, no shimmer animation (D-216).

## Rulings

- A frame beats DECISIONS.md, which beats skills (D-228).
- Every screen works at all sizes: phone 390×844 and desktop 1440, in light and dark.
- Light theme: neutral grey (#F7F7F7 page, white cards with an #E2E2E2 border), never cream.
- Light inputs use a warm-grey #8C8170 1.5px ring, as drawn.
- Inter for headings, the wordmark, dates and prices. No monospace for values.
- Button pills about 56px CSS, labels bold about 19–20px. Primary buttons stay black in both themes, unless a frame draws otherwise; say so if it does. On b10 dark, "Share profile" is drawn as a light pill with dark text: match the frame (D-228).
- Bottom docks have a full-width 1px divider above them.
- No animations or effects that were not asked for (D-216).
- Tap targets 44 px or more. Cloudflare free plan only.
- Only MYTICKET_* env names (existing Supabase client names stay). Staging Supabase only (qpomuthjhpjivauuvjso); never touch Supabase prod.
- For any non-frame reference, give its exact page URL and use Firecrawl on that page. The frames still win.

## Proof required

- Step-by-step screenshots of each live route, phone and desktop, light and dark.
- `npm run sbs -- --ids b10,b10-dt,b11,b11-dt,sr1,sr1-dt,sr2,sr2-dt,nw1,nw1-dt,sk1,sk1-dt --themes light,dark`: same-size side-by-sides of all 12 ids, phone and desktop, light and dark, from the final head, under `artifacts/sbs/`. Check each by eye; MAE scores do not prove a match.
- All checks pass: lint, typecheck, unit, build, db-rls, db-drift, secrets-scan, env-names, e2e (including guardrails and design-check), with exit codes.
- 9/9 CI jobs green on both the push run and the PR run for the final head, with run ids. No videos.

## Out of scope: do not touch

- 063a files: `src/app/account/{settings,saved,name,blocked,feedback}/**`, `src/components/account/` except `security/`, `src/styles/account.css`, migration 20261216000300.
- 063b files: `src/app/account/{phone,email,secure,password,delete,confirm}/**`, `src/components/account/security/**`, `src/styles/account-security.css`, migration 20261216000400.
- `src/components/shell/SiteHeader.tsx`, `SiteFooter.tsx`, `src/components/home/**` look (reuse components as they are), `src/components/ui/*`, the event page, auth code, transfers (062), organiser files, payments, payouts.
- `scripts/design-check.mjs`, `scripts/sbs/**` (except frame rows), `.github/workflows/ci.yml`.

Shared with 063a and 063b: `design/frame-map.json` and `scripts/sbs/frames.json` (append or edit only your own rows, keep both files identical), and `src/app/preview/g1/[state]/page.tsx` (dispatch lines only, to your own `src/components/discover/DiscoverPreview.tsx`). Put new styles in `src/styles/discover.css`, and new components in `src/components/discover/`.

## Skills (guide, not rulebook)

Consider from `.cursor/skills`: nextjs-best-practices, nextjs-on-cloudflare, supabase, supabase-postgres-best-practices, mobile-native, wcag-accessibility, ui-ux-pro-max, semantic-html-and-seo, web-perf, verification-before-completion, fix-ci. If a skill conflicts with a frame or decision, follow the frame or decision and say so.

## Report

Use `docs/agent/report-template.md`: head sha, PR, base, CI runs per job, proof files with exit codes, open questions, and skills used, one line each. Say which previews and live routes render each frame, how search filtering works and which data it reads, and list any migration and backend gaps.
