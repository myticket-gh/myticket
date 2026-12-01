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

Check every build on phones, iPads (both orientations), laptops, and large desktops, in light and dark mode.

## Not in this folder

These guides come from official docs, not from files in this folder. Agents should consult them when the work involves those platforms:

- Supabase, including Supabase Postgres best practices: https://supabase.com/docs
- Cloudflare, including Workers best practices and Wrangler: https://developers.cloudflare.com/workers/ and https://developers.cloudflare.com/workers/wrangler/
- Next.js on Cloudflare: https://opennext.js.org/cloudflare
