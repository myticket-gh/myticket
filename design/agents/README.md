# My Ticket · build agents (briefed, not started)

**7 agents in all.** None of them builds anything until the PM gives a written go with the owner's approval.

| File | Agent | One line |
|---|---|---|
| `00-pm.md` | PM · Events & Ticketing App | Plans, briefs, reviews and owner approval gates; the only agent who talks to the owner. |
| `01-architect.md` | Architect & spec | Writes specs and acceptance criteria from the locked decisions and v13; never writes code. |
| `02-backend-payments.md` | Backend & payments | Supabase staging (London), money ledger, Paystack main account + Transfers (hold mode), dormant split, caps, Ed25519 QR, Resend, WhatsApp Cloud API, pg_cron outbox. |
| `03-frontend-scanner.md` | Frontend & scanner | Next.js PWA screens from v13 and the offline gate scanner. |
| `04-testing.md` | Testing | Tests first, plus break-it drills: dropped payments, duplicate webhooks, last-ticket race, offline scan. |
| `05-security-reviewer.md` | Security reviewer | Read-only; flags BLOCKER / HIGH / NIT findings only. |
| `06-design-system.md` | Design system | Tokens, components and the Figma file. |

Hosting: Cloudflare Workers (Next.js via OpenNext), preview/staging on Cloudflare, production only with the owner's approval. Supabase, Paystack, Resend, PostHog and Sentry unchanged.

References: spec PR **myticket-gh/myticket #1**; designs `/workspace/my-ticket/designs/v13.1/` (local HTML board is the source of truth; Figma file AJNsqlKKJoUXt4C0KbZO57 is behind until updated); flow map `designs/v13.1/FLOW-MAP.md` and the Page "My Ticket screen flow map". Decisions to D-167 (local `docs-t168/`; staged for the repo in `repo-stage-t174/`, not pushed).
