> **t168u (1 Dec 2026, local only, not pushed):** D-49 is now superseded by D-144 (hold, then Transfer after the event), D-109 and D-127 are reworded, and D-144 to D-155 are added; see `docs-t168/DECISIONS.md` and the t168u section at the end of `PROMPT.txt`. A future spec run must append D-144–D-155 and mark D-49 superseded.

> **t174u (1 Dec 2026, local only, not pushed):** the t170u review fixes add D-156 to D-167 and amend D-08, D-14, D-19, D-23, D-33, D-90, D-110, D-117, D-122, D-130, D-132, D-133, D-136, D-145, D-146, D-147 and D-154; SPEC.md is updated to match (see the t174u section at the end of `PROMPT.txt` and `reviews/apply-t174-changelog.md`). A staged copy for the repo, with the design board in a `design/` folder (D-166), is in `repo-stage-t174/`. Pushing needs the owner's yes.
Status: applied on branch `spec/master-spec` (D-01–D-62 kept as they were, including D-49 split-only wording; D-57 given the AT Money note; D-63–D-143 appended; SPEC.md updated). This is the brief that was used.

# Brief for one cloud agent run (spec-only, not a build agent)

Draft only. Not started, not pushed. Run only after the owner says go (updated 30 Nov 2026, t146u).

Repo: myticket-gh/myticket. Branch: `spec/master-spec` (PR #1). Do NOT merge, do NOT open new PRs, do NOT touch any other branch or file.

1. Check out `spec/master-spec`.
2. Edit only `docs/DECISIONS.md` and `docs/SPEC.md`:
   - Append the rows in DECISIONS-additions.md (below) to the decision table: D-38 to D-143, 106 rows, no gaps, including D-63 (hosting on Cloudflare). If D-38 is already taken, number from the next free id and keep the cross-references consistent.
   - Mark superseded or amended older rows as the new rows say:
     - D-38, D-40, D-41 supersede the older fee, free-ticket and "full refund including fees" rows.
     - D-63 supersedes any Vercel hosting row.
     - D-64 supersedes "Featured deferred" in D-48.
     - D-94 amends the older "seller price on cards" rule: mark that row "Superseded by D-94". D-105 is recorded as deferred (after launch).
     - D-91, D-111, D-112 amend D-87; D-136 amends D-112; D-109 amends D-49 and D-88; D-113 amends D-102.
     - D-122 (refunds never include fees) amends D-110 and D-119 and supersedes every "full refund" / "including fees" wording.
     - D-123: only the 30-second rotating QR ships; no 15-second mode anywhere. Closes §16 #13.
     - D-118 is the rewritten version (organisers see only each buyer's name and ticket type; never phone or email). Use this wording, not the older t133u one.
     - D-134 closes the D-115 open point, D-138 closes the D-117 open points, D-139 closes the D-118 open point.
     - D-142 sets the free-ticket warning at 90 of 100; D-143 renames the network in D-57 to "AT Money".
   - Apply every change in SPEC-changes.md (below), including the "v13: hosting on Cloudflare (D-63)" section and the line-numbered edits in the t134u/t135u and t136u sections, and nothing else. Line numbers refer to the master spec as of 30 Nov 2026; if they have moved, match the quoted text instead.
3. One commit: "spec: owner's locked decisions D-38 to D-143 (v12, v13, v13.1, t127u fix pass, t133u–t146u)". Push to `spec/master-spec` only.
4. Reply with the commit sha and a short list of sections changed. No secrets in commits or messages (secret names only).

(Paste DECISIONS-additions.md and SPEC-changes.md under this brief. The D-63 row and the hosting edits from SPEC-hosting-change.md are already in them, so don't paste that file too, or D-63 gets added twice.)
