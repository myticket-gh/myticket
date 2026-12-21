# Brief 066 — Admin (internal, 22 frames)

Base: `build/001-foundations` (`27f3d6af`, after PR #50). Branch: `build/066-admin`.
Migration version reserved for this PR: **`20261216000700_admin_screens.sql`** (do not reuse any other version; do **not** apply to staging or prod).

## Approved frames (22 ids, 44 PNGs under `design/approved/`)
Frames beat `DECISIONS.md`, which beats skills (D-228). Match every approved PNG in light and dark, phone (`390`) and desktop (`1440`):

1. `ad1` / `ad1-dt` — Admin · owner sign-in (Google only, allowlisted owner account).
2. `ad3` / `ad3-dt` — Admin · organiser verification queue.
3. `ad4` / `ad4-dt` — Admin · organiser review detail (approve / refuse / request info).
4. `ad5f` / `ad5f-dt` — Admin · new events flagged by the automatic check (D-128).
5. `ad7w` / `ad7w-dt` — Admin · refund safety stop, the rest waits for the owner (D-130).
6. `ad9` / `ad9-dt` — Admin · featured slots calendar (live at launch).
7. `ad10` / `ad10-dt` — Admin · users and blocks.
8. `ad11` / `ad11-dt` — Admin · audit log.
9. `ad12` / `ad12-dt` — Admin · staff and roles (owner only for now).
10. `ad13` / `ad13-dt` — Admin · featured review (approve or refuse).
11. `ad15` / `ad15-dt` — Admin · money owed by organisers (debts list, D-147, D-159).

## Scope & backend
- **Database (`supabase/migrations/20261216000700_admin_screens.sql`):**
  - Check existing admin/organizer/featured/refund/audit tables first so you extend rather than duplicate. Keep migrations compatible with `065` (`featured_slots` may only have the stub columns on `build/001-foundations`, so guard any reads/extensions cleanly with `if not exists` or keep featured-slot admin queries resilient).
  - Add any missing admin views/tables/RPCs needed for organiser verification review, flagged events review (`D-128`), refund safety-stop release (`D-130`), users/blocks, audit log, staff/roles (owner-only), featured review/calendar, and organiser debts (`D-147`, `D-159`).
  - Strict RLS & security: every admin table and RPC must deny `anon` and non-admin authenticated users (`revoke execute ... from anon, public`, owner allowlist check). Add `db-rls` test coverage.
  - Never turn on payouts (`PAYOUT_RELEASE_ENABLED` stays off).
- **Routes & UI:**
  - Live routes under `/admin/*` matching the `liveRoute` entries in `design/frame-map.json`, gated by the existing admin allowlist + MFA guard (never break existing `/admin`, `/admin/mfa/*`, `/admin/rules`, `/admin/payouts`, `/admin/limits`, `/admin/reports`, `/admin/sales-holds`).
  - Previews at `/preview/g1/<id>` for all 22 frame ids using a dedicated `AdminPreview.tsx` + dedicated stylesheet (do not edit shared `SiteHeader.tsx`, `SiteFooter.tsx`, or `src/components/ui/*`).
  - Remove `"planned": true` from all 22 rows in `design/frame-map.json` and `scripts/sbs/frames.json` once built (keep both files identical).

## Skills (guide, not rulebook — report which you used)
Read and weigh `.cursor/skills/` relevant to this task: `ui-ux-pro-max`, `supabase-postgres-best-practices`, `nextjs-best-practices`, `mobile-native`, `wcag-accessibility`, `security-audit`, `verification-before-completion`. If a skill conflicts with an approved frame or `DECISIONS.md`, follow the approved frame / `DECISIONS.md` and note it in your report.

## Proof & exit criteria
- Shoot all **44 side-by-sides** (`22 ids × light & dark`) from the **final head** and commit them under `artifacts/sbs/sbs-<id>-<theme>.png` (verify zero blank BUILD halves).
- Open a PR against `build/001-foundations`. Wait until **both** push and PR CI runs are **9/9 green** (`secrets-scan`, `env-names`, `lint`, `typecheck`, `unit`, `build`, `db-rls`, `db-drift`, `e2e`).
- Do **not** merge the PR and do **not** apply the migration. Report PR URL, final head sha, CI run URLs, skills used, and any decisions.
