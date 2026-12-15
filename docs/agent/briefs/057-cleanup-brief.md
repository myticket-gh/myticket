# 057: Rules file, automatic checks, side-by-side script, ticket and money tests

Repo myticket-gh/myticket. Branch `build/057-guardrails` off `build/001-foundations` (now at merge 0440804). One PR into `build/001-foundations`. Do not merge it. I review and merge.

Read first: `/cursor/stores/bot/briefs/023c-handover.md` (your predecessor's handover, with the side-by-side recipe, the frame-to-route table and the repeated review failures). Then read `DECISIONS.md` and the repo README.

## Why
The last round took 5 review cycles, and every failure was a computed value that was off the frame (font face, weight, width, wording per breakpoint, opacity), then a stale screenshot. Briefs reached 4,300 words because they repeat standing rules. Move the rules into the repo and into CI, so future briefs are about 800 words.

## Do
1. **Rules file.** Create `AGENTS.md` at the root, plus `.cursor/rules/myticket.mdc` pointing to it, holding the standing rules. Approved frames are the spec and frames beat DECISIONS.md, which beats skills (D-228). Every screen works at all sizes, in light and dark. Only MYTICKET_* env names, never SokoChat keys. Never touch Supabase prod; staging only. PAYOUT_RELEASE_ENABLED stays off. Cloudflare stays on the free plan. Skills are a guide, not a rulebook, so flag conflicts. Reports list the skills used, one line each. Proof is step-by-step screenshots, side-by-sides and command output with exit codes, never video. Bugs are reproduced (with before and after shots) before fixing. Keep it tight, about 1 page.
2. **Side-by-side script in the repo.** Add `scripts/sbs.mjs` plus `npm run sbs -- --ids s06,tk5 --themes light,dark`. It builds the frame-to-route-viewport map from the handover table as a checked-in JSON (`design/frame-map.json`), drives Playwright as the handover describes (production `next start`, init script, waits, removes the dev overlays) and composes approved|build images. The font fix must not need sudo edits to `/etc/fonts`: bundle or load Inter for screenshots another way, and prove `getPlatformFontsForNode` reports Inter. Approved frames: copy only the PNGs the map needs from `/cursor/stores/bot/approved-refs/` into `design/approved/` (check the total size and report it). Output goes to `artifacts/sbs/` (gitignored).
3. **CI checks** (a new job, or extend e2e; keep the existing 9 green and say exactly which job changed):
   - No horizontal scroll at the 19 sizes in `e2e/buyer-pass.spec.ts`, across every route in the frame map plus `/`, `/e/[slug]` and checkout.
   - The sticky header never covers a primary action at 0/25/50/75/100% scroll.
   - Off-palette colours: computed colours outside the token set fail (build the allowlist from the design tokens and list it).
   - No white primary button in dark mode, with exceptions for s06's cream secondary and the black primaries on s06L, s06R and tk, as drawn.
   - Frame assertions from handover section 3 for the 023c screens (money in the body face, fee 400 and price 800, dimmed opacity 0.45, desktop `.tk-page` 760, segment half the track, a12/w1 dialog 560 wide from 1024px, mt2 two columns, exact strings per breakpoint).
4. **Automatic design check.** `npm run design-check` screenshots each mapped screen and computes a pixel or structural diff against its frame. It writes a report and fails above a threshold you calibrate on the merged 023c screens (report the calibration numbers). It runs in CI as non-blocking at first (it reports and uploads artifacts). It does not replace my own review.
5. **Ticket property tests** (fast-check or similar, in vitest), over the existing ticket and scan domain code: a ticket can't be scanned in twice, can't be transferred after use, and is never valid after a refund. If a rule isn't enforced, write the failing test, fix it with the smallest change, and say so.
6. **Money-flow statechart.** Write `docs/money-flow.md` with a Mermaid statechart of payment, refund, payout, transfer and scan states taken from the actual code and DB (not invented), plus tests that no step can be skipped or repeated: no payout before the event ends, never both a refund and a payout on the same ticket, and idempotent webhooks. Mark any gap between the diagram and the code as GAP.
7. **Prune bad examples.** Sweep for `eslint-disable`, `@ts-ignore`, `@ts-expect-error`, `any` and dead workarounds. Fix them or justify each one left. Add a lint rule or CI grep so new ones fail. Clearly label or gate the sample-event `displayOnly` fallback so it can't be mistaken for a real event on staging.
8. **Sentry.** Report whether Sentry is actually wired on staging (DSN env name, client and server, does an error reach it). Change nothing in Sentry itself. I'll set up the daily watch.
9. **Templates.** Add `docs/agent/brief-template.md` (about 800 words max: scope, frames, rulings, proof required) and `docs/agent/report-template.md` (head sha, CI run ids with per-job results, a proof file list, UNCERTAIN items, and skills used one line each).

## Don't
Change any screen's look (except a fix forced by a new check, which needs a before|after side-by-side). Touch the footer or the sticky header (that's held for a later batch). Edit `/cursor/stores/bot/approved-refs/`. Use Supabase prod or real keys.

## Proof I need
- 9/9 (or the new total) green on both the push and PR runs for the final head.
- A deliberately broken commit, or a local run, showing each new check fails, with the output, then reverted.
- Sample `npm run sbs` output for s06 and tk5-dt, in light and dark, saved to `/cursor/stores/bot/sbs-057/`.
- The design-check calibration table.
- The property-test and money-flow test output, and the statechart.

## Skills (guide, not rulebook)
verification-before-completion, principle-encode-lessons-in-structure, principle-build-the-lever, statechart, tdd, principle-test-behavior-not-implementation, typescript-best-practices, run-smoke-tests, fix-ci, technical-writing, deslop. Report which you used, one line each.

## Report
Under 500 words, using your new report template. Also list known leftovers you found, such as desktop tk2 and tk6 still saying "this phone" (check those against the frames, but don't fix them here).
