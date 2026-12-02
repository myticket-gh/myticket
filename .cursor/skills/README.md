# Agent skills for My Ticket

Use these skills when building or reviewing My Ticket. They are a guide, not a rulebook. `DECISIONS.md` wins. If a skill disagrees with a decision or with your own judgement, follow the decision, and flag the disagreement in your report.

## Skills in this folder

- **ui-ux-pro-max** — Designing, building, or reviewing pages, components, layout, typography, colour, and interaction. Use for every visible My Ticket screen.
- **wcag-accessibility** — WCAG 2.2 AA checks: contrast, focus, labels, keyboard and screen-reader use. Run in both light and dark mode on every new or changed screen.
- **mobile-native** — Make the PWA feel right on phones, especially iPhone Safari: tap targets, zoom, notches, 100vh, hover and scroll quirks. My Ticket is tested first on iPhone.
- **security-audit** — Security review of auth, payments, tickets, admin, and APIs. Use for audits, threat reviews, and before anything that handles money or personal data.
- **payment-integration** — Paystack checkout, webhooks, refunds, and payment-processor work. Use whenever money movement is designed or changed.
- **test-driven-development** — Write a failing behavioural test first, then the change. Use for new features, payments, inventory, and bug fixes.
- **nextjs-best-practices** — Next.js App Router: Server Components, data fetching, routing, and frontend structure.
- **karpathy-guidelines** — How to write, review, or refactor code clearly and simply.
- **break-ui** — Stress-test screens with worst-case data (long names, missing fields, huge counts, tight widths). Use before calling a screen done.
- **emil-design-eng** — UI polish: spacing, states, motion, and the small details that make checkout and tickets feel finished.
- **taste-skill** — Catch generic or sloppy frontend. Use when reviewing visual quality against the My Ticket brand.
- **semantic-html-and-seo** — Semantic HTML, page titles, meta text, and alt text for event pages and public flows.
- **systematic-debugging** — Bugs, failing tests, and unexpected behaviour. Find the root cause before changing code.
- **repeated-component-alignment** — Keep repeated items aligned: ticket cards, event lists, order rows, and scanner results.
- **modal-and-overlay-patterns** — Modals, drawers, bottom sheets, and popovers (checkout prompts, confirmations, MFA, refunds).
- **animation-performance** — Keep motion inside the frame budget, especially on mid-range phones.
- **ask-sonner** — Toast notifications with Sonner: setup, styling, and behaviour.
- **supabase** — Supabase products, docs lookup, and security defaults. Copied verbatim from Supabase.
- **supabase-postgres-best-practices** — Postgres rules for schema, SQL, RLS, and migrations. Copied verbatim from Supabase.
- **nextjs-on-cloudflare** — Next.js on Cloudflare Workers. Copied verbatim from Cloudflare. My Ticket stays on OpenNext; see DECISIONS.md.
- **workers-best-practices** — Production Workers: config, runtime, and platform APIs. Copied verbatim from Cloudflare.
- **ponytail** — Write, fix, or refactor with the smallest change that fully solves it. Use to keep My Ticket code simple and avoid over-engineering.
- **ponytail-review** — Plain-English review of a change for correctness, safety, tests, speed, and lean code. Changes nothing.
- **ponytail-audit** — Ranked review of a whole area for bugs, security, untested risky code, slow paths, and dead code. Changes nothing.
- **review-animations** — Review motion code against a high craft bar. Default to flagging; approval is earned.
- **improve-animations** — Survey motion in the app, then write a ranked audit and plans. Plans only; it does not apply the changes.
- **animate** — Build a new animation from scratch: whether it should move, which properties, timing, and how it interrupts or exits.
- **choreograph** — Coordinate several elements that animate together so a group reads as one motion, not a pile of separate ones.
- **animation-vocabulary** — Turn a vague motion description into the exact term. For naming an effect, not designing or building one.
- **find-animation-opportunities** — Find places that should animate, and reject ones that shouldn't. Proposes motion; does not implement it.
- **apple-design** — Apple-style interface and motion guidance for the web: gestures, springs, sheets, typography, and reduced motion. Useful for the iPhone-first PWA.
- **pick-ui-library** — Pick a library for a given frontend task from a curated list. Only use when explicitly asked.
- **prototype** — Build several genuinely different versions of a UI piece so one can be chosen. Only use when explicitly asked.
- **awwwards-inspiration** — Find design references when a screen needs a stronger look, or when asked for inspiration research.
- **remove-animations** — Find motion the interface doesn't need and remove it. Subtracts only; it never adds or retunes motion.
- **verification-before-completion** — Do not claim work is done without fresh verification evidence. Run the check, read the output, then state the result.
- **requesting-code-review** — Request an independent code review after a major feature or before merge, using the included reviewer brief.

Check every build on phones, iPads (both orientations), laptops, and large desktops, in light and dark mode.

## Official copies

These four folders are verbatim copies of the upstream skill, including `SKILL.md` and reference files. Do not edit them in place. Refresh them from the recorded commit.

| Skill | Source | Commit |
| --- | --- | --- |
| supabase | https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase | `c9be0e931b7930f7d02126d04774d904c381e7d7` (2026-10-02, supabase/agent-skills) |
| supabase-postgres-best-practices | https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices | `c9be0e931b7930f7d02126d04774d904c381e7d7` (2026-10-02, supabase/agent-skills) |
| nextjs-on-cloudflare | https://github.com/cloudflare/skills/tree/ff191de7d903788eceaf516a514ae7d3b56b924a/skills/nextjs-on-cloudflare | `ff191de7d903788eceaf516a514ae7d3b56b924a` (2026-11-24, cloudflare/skills) |
| workers-best-practices | https://github.com/cloudflare/skills/tree/ff191de7d903788eceaf516a514ae7d3b56b924a/skills/workers-best-practices | `ff191de7d903788eceaf516a514ae7d3b56b924a` (2026-11-24, cloudflare/skills) |
