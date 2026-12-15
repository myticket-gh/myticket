# My Ticket standing rules

Approved frames in `design/approved/` are the spec. Frames beat `docs/DECISIONS.md` (D-228). `docs/DECISIONS.md` beats skills. When a skill conflicts with a frame or a decision, follow the frame or the decision and say so.

Every screen works from 320 to 1920 wide, including 1024×600, in light and dark. No horizontal scroll. A sticky or fixed bar must not cover text or a primary action. Check at 0, 25, 50, 75, and 100 percent of scroll. The tk1 primary under the sticky header at 1024×600 is a known bug. Keep that check as an expected failure. The header fix is held for a later batch. Do not restyle the footer or the sticky header in this batch.

In dark mode a main primary is a light fill with dark text. Black primaries stay where the frames draw them: s06L, s06R, duplicate, and the tk screens. s06 keeps the cream secondary `#f3ede3` on `#14110e`.

Environment names are `MYTICKET_*` only. Never read `PAYSTACK_*`, `WHATSAPP_*`, or `META_*`, and never use SokoChat keys. Never touch Supabase production. Staging only. `PAYOUT_RELEASE_ENABLED` stays off. Cloudflare stays on the free plan.

Skills are a guide, not a rulebook. Flag a conflict instead of silently following the skill.

Reports list the skills used, one line each. Proof is step-by-step screenshots, side-by-sides, and command output with exit codes. Never video. Reproduce a bug, with before and after shots, before fixing it.

Do not bring back scroll-snap, and do not pad a height to force a fit. `home.css` loads after `ticket.css`. A ticket rule that must survive that order includes `.hm-root` in the selector.

Side-by-sides: `npm run sbs -- --ids s06,tk5-dt --themes light,dark`. The frame map is `design/frame-map.json`. Approved PNGs are `design/approved/`. Output is `artifacts/sbs/`.
