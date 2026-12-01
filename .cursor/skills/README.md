# Cursor skills for My Ticket build agents

Extract `skills.tar.gz` at the repository root so files land at `.cursor/skills/<skill-name>/`. Cursor cloud agents read that folder automatically. Load the named skill before the relevant work, and list which skills were used in the report.

| Skill | When to use it | Files |
| --- | --- | ---: |
| `supabase` | Any Supabase work: Auth, RLS, migrations, CLI, MCP, Storage, or client libraries. | 4 |
| `supabase-postgres-best-practices` | Before writing or changing Postgres schema, SQL, indexes, or RLS, or when diagnosing slow queries. | 36 |
| `nextjs-on-cloudflare` | Building, migrating, or deploying Next.js on Cloudflare Workers (vinext vs OpenNext). | 1 |
| `security-audit` | Security questions, a focused review, or a full audit of the codebase. | 20 |
| `wcag-accessibility` | Designing, building, or reviewing any user-facing interface for WCAG 2.2 AA. | 1 |
| `mobile-native` | Making the web app feel native on a phone (viewport, touch, safe areas, PWA chrome). | 1 |
| `ui-ux-pro-max` | Designing, reviewing, or implementing UI, typography, colour, layout, or interaction patterns. | 44 |
| `emil-design-eng` | Polishing UI motion, component feel, and the small interaction details that make an interface feel right. | 1 |

**Total:** 8 skills, 108 files. Archive: `skills.tar.gz` (488 KB).

**`ui-ux-pro-max` omissions** (to keep the skill under 2 MB): the large Google Fonts catalog and licence dump, the upstream Phosphor icon dump, Python test fixtures, and bytecode caches. Curated typography, icon, style, colour, UX, and stack data, plus the search scripts, are included. `--domain google-fonts` will not work; use `typography` and `icons` instead.

Search the UI/UX skill from the repo root with:

```bash
python ".cursor/skills/ui-ux-pro-max/scripts/search.py" "<query>" --domain <domain>
```
