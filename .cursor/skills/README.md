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

### Cursor team kit
- **check-compiler-errors** — Run compile and type-check commands and report failures
- **control-cli** — Build or adapt a local harness to drive, inspect, and profile an interactive CLI or TUI without external services.
- **control-ui** — Build or adapt a local browser/CDP harness to drive and inspect a web, IDE, or Electron UI.
- **deslop** — Remove AI-generated code slop and clean up code style
- **fix-ci** — Find failing PR checks, inspect logs or external check links, and apply focused fixes
- **fix-merge-conflicts** — Resolve merge conflicts non-interactively, validate build and tests, and finalize conflict resolution
- **get-pr-comments** — Fetch and summarize review comments from the active pull request
- **loop-on-ci** — Monitor PR checks and fix failures until green.
- **make-pr-easy-to-review** — Prepare PRs for review by cleaning noisy history, improving PR descriptions, and adding reviewer guidance without changing code behavior.
- **new-branch-and-pr** — Create a fresh branch, complete work, and open a pull request
- **review-and-ship** — Review the current branch for bugs, intent fit, and test coverage; run or write tests; commit focused work; open or update a PR.
- **run-smoke-tests** — Run Playwright smoke tests, debug failures, and verify fixes
- **verify-this** — Verify a claim with fresh local evidence: restate it falsifiably, capture baseline and treatment, compare artifacts, and return VERIFIED, NOT VERIFIED, or IN
- **weekly-review** — Produce a weekly synthesis of authored commits with highlights by bugfix, tech debt, and net-new work
- **what-did-i-get-done** — Summarize authored commits over a user-specified time period into a concise update
- **workflow-from-chats** — Extract durable working preferences from recent Cursor chats and convert them into skills, rules, or workflow docs.

### Thermos
- **thermo-nuclear-code-quality-review** — Run an extremely strict maintainability review for abstraction quality, giant files, and spaghetti-condition growth.
- **thermo-nuclear-review** — Comprehensive security and correctness audit of a branch's changes.
- **thermos** — Launch both thermo-nuclear review subagents in parallel, then synthesize their findings. Needs the thermos subagents `thermo-nuclear-review-subagent` and `thermo-nuclear-code-quality-review-subagent`, which are not copied.

### PR review canvas
- **pr-review-canvas** — Render a PR diff review as a Cursor Canvas that groups changes by reviewer importance, separates boilerplate from core logic, and highlights tricky or unexpe

### Continual learning
- **continual-learning** — Orchestrate continual learning by delegating transcript mining and AGENTS.md updates to `agents-memory-updater`. Needs the `agents-memory-updater` agent and the continual-learning stop hook, which are not copied.

### Orchestrate
- **orchestrate** — Use only when the user explicitly types `/orchestrate <goal>` to decompose a large task, spawn a tree of parallel cloud-agent workers/subplanners/verifiers v

### Cursor SDK
- **cursor-sdk** — Guide users building apps, scripts, CI pipelines, or automations on top of the Cursor TypeScript SDK (`@cursor/sdk`).

### Create plugin
- **create-plugin-scaffold** — Create a new Cursor plugin scaffold with a valid manifest, component directories, and marketplace wiring.
- **review-plugin-submission** — Audit a Cursor plugin for marketplace readiness.

### Grok voice
- **add-dictation** — Use when the user runs /add-dictation or wants speech turned into text with Grok speech-to-text: a mic button that dictates into the composer, live captions,
- **add-read-aloud** — Use when the user runs /add-read-aloud or wants the app to speak text with Grok text-to-speech: read-aloud button on assistant replies, auto-speak, TTS, voic
- **add-voice** — Use when the user runs /add-voice, types Voice Mode, or asks to add Grok realtime voice to an app, including replacing an STT-LLM-TTS cascade or OpenAI Realt
- **debug-voice** — Use when the user runs /debug-voice, says voice mode has flaws, asks to see or capture what happened in a Grok realtime voice session, or a voice integration

### CLI for agents
- **cli-for-agents** — Designs or reviews CLIs so coding agents can run them reliably: non-interactive flags, layered --help with examples, stdin/pipelines, fast actionable errors,

### Agent compatibility
- **check-agent-compatibility** — Run the full repository compatibility pass: scanner score, startup path, validation loop, and docs reliability. Needs the plugin agents `compatibility-scan-review`, `startup-review`, `validation-review`, and `docs-reliability-review`, which are not copied.

### Docs canvas
- **docs-canvas** — Render a documentation-style Cursor Canvas that organizes architecture notes, API references, walkthroughs, and how-tos into a navigable layout with sections

### Pstack
- **architect** — Sketch types, signatures, and module structure before code, then stay in the loop while implementation fills in.
- **arena** — Spawn N parallel candidates at the same task, pick a base, graft the strongest parts of the losers into it.
- **automate-me** — Use for "automate me", "create/update/refresh my -mode skill", "turn/capture my preferences or working style into a skill", or wanting agents to follow
- **benchmark-checklist** — Vet a perf measurement (limiter, tuning, limits, errors, repeatability, relevance, and whether the work happened) before you report or act on it.
- **blast-radius** — Find what a change could break somewhere else before it ships, beyond the diff, and prove the one fact it's safe because of by running real code instead of w
- **bro** — Restate the last message in plain human language, with no jargon.
- **correct** — Find the mistakes agents keep repeating in this repo and make each one impossible.
- **create-formal-verification-skill** — Generate a project-local skill that formally verifies the code where a bug costs the most and tests reach the least, in any language, with whichever verifica
- **create-verification-skill** — Generate a project-local verification skill that drives your app the way a user does — any language, framework, or platform.
- **figure-it-out** — Design an auditable playbook when no narrower one fits: a large migration, an ambitious multi-part change, or work a human reviews after stepping away.
- **how** — Use for "how does X work", code walkthroughs before changing something, and placement / ownership / layering questions ("where should this live", "which
- **in-your-own-words** — Restate in your own words what you think the user's goals are and what problem they're trying to solve.
- **interrogate** — Use for "interrogate", "adversarial review", "multi-model review", "challenge this", "stress test this code", "find blind spots", or "tear this
- **ketchup** — Catch the user up on what changed in this chat since their last message, in plain words and small visuals.
- **ketchup-video** — Catch the user up like /ketchup, with a short subtitled video of slides for what happened and the waiting calls as text under it.
- **maintain-formal-verification-skill** — Bring a project's formal verification back in line with the code after the code changes: find the commits that touched verified code, update the model, harne
- **maintain-verification-skill** — Periodic pass that keeps a project's verification skill and feature map honest: parallel source readers per feature, one live session driving every feature,
- **make-bot-ui** — Use when building a custom UI (page, dashboard, buttons) that should wake a Grok Bot over a webhook, when the user must provide a webhook sender key, or when
- **no-comments** — Spawn Comment Sicko, fix accepted findings, and offer encodings for claimed constraints. Needs the `comment-sicko` agent, which is not copied.
- **no-prose** — Audit unstructured agent-facing prose, replace enforceable rules with code, types, lints, and tests, and prune remaining text by blinded ablation.
- **poteto-help** — Guides users through pstack setup, /poteto-mode, and picking the skill, playbook, or principle for a task. Points at the `poteto-agent` subagent, which is not copied.
- **poteto-mode** — poteto's agent style for concise, detailed responses, deliberate subagents, unslopped prose, simple code, and verified work. Needs the `poteto-agent` subagent, which is not copied. `worker.md` is in this folder.
- **principle-attack-the-premise** — Apply when two or more fixes that share one premise have failed the same gate.
- **principle-boundary-discipline** — Apply when wiring validation, error handling, or framework adapters.
- **principle-build-the-lever** — Apply to any non-trivial work, not just bulk work: edits, migrations, analyses, checks.
- **principle-encode-lessons-in-structure** — Apply when you catch yourself writing the same instruction a second time, or notice a recurring correction.
- **principle-exhaust-the-design-space** — Apply when facing a novel UI interaction or architectural decision with no precedent in the codebase.
- **principle-experience-first** — Apply when product, UX, or feature-scope tradeoffs come up.
- **principle-explain-the-number** — Apply before you measure, and before you trust, report, or act on a number you measured: a speedup, a regression, a throughput, a latency, or an eval result.
- **principle-fix-root-causes** — Apply when debugging.
- **principle-foundational-thinking** — Apply before writing logic: choosing core types and data structures, sequencing scaffold-vs-feature work, asking what concurrent actors share.
- **principle-guard-the-context-window** — Apply when context is filling up: large outputs, long files, repeated reads, fan-out planning.
- **principle-laziness-protocol** — Apply when refactoring, evaluating diff size, or tempted to add abstractions, layers, or signal threading.
- **principle-make-operations-idempotent** — Apply when designing commands, lifecycle steps, or processing loops that run amid crashes, restarts, and retries.
- **principle-migrate-callers-then-delete-legacy-apis** — Apply when introducing a new internal API while old callers still exist.
- **principle-minimize-reader-load** — Apply when reviewing or shaping code that's hard to trace.
- **principle-model-the-domain** — Apply when writing stateful logic, or when code branches a lot or repeats a shape assumption across files.
- **principle-never-block-on-the-human** — Apply when tempted to ask 'should I do X?' on reversible work.
- **principle-outcome-oriented-execution** — Apply during planned rewrites and migrations with explicit phase boundaries.
- **principle-prove-it-works** — Apply after completing a task, before declaring done.
- **principle-redesign-from-first-principles** — Apply when integrating a new requirement into an existing design.
- **principle-separate-before-serializing-shared-state** — Apply when concurrent actors might write to the same file, branch, key, or state object.
- **principle-sequence-verifiable-units** — Apply to multi-step work (sweeps, migrations, runs of similar edits) and to how you stack commits and PRs.
- **principle-subtract-before-you-add** — Apply when sequencing an addition, refactor, or rewrite.
- **principle-test-behavior-not-implementation** — Apply when you write, change, or keep a test.
- **principle-type-system-discipline** — Apply when designing types, reviewing a function signature, or writing code in any statically-typed language.
- **recall** — Reconstruct your recent working context from your own chat history, live state, and the shared record (user reports, prior fixes, incidents), then hand back
- **reflect** — Mine the active transcript for durable learnings and route each to a concrete edit on an existing skill.
- **reframe** — Teach the expert words for what the operator is building, borrow words from neighboring fields that solved the same problem, then rewrite their description w
- **setup-pstack** — Configure which models pstack uses per role and at what reasoning budget.
- **sharpen** — Make a task deeper, not bigger, then rewrite the prompt.
- **show-me-your-work** — Keep a reviewable decision trail for long-running or unattended work: a TSV log with one row per decision (what, why, evidence, result).
- **statechart** — Check a TLA+ model with TLC or a Lean 4 proof and draw it as Mermaid.
- **swarm** — Fan out N parallel workers, drain them, and return one report.
- **tdd** — Use only when the user explicitly asks for TDD, a failing test, or a regression test, OR when the bug has an obvious cheap local test target.
- **teach** — Explain a body of work plainly so a person actually understands it.
- **technical-writing** — Layered technical-writing standard: Diátaxis structure, Google developer style sentences, STE instruction rules, Global English syntax.
- **typescript-best-practices** — TypeScript best practices.
- **unslop** — Cut AI tells from any writing.
- **why** — Use for 'why does X work this way', 'why we picked Y', design rationale, regressions, postmortems, or data-backed thresholds.

### Council
- **council** — Bring a guest from another model family in for a second opinion, a back and forth, a hand-off build, or the full plan, review, build and cold-check loop. Formerly Claudex Loop.
- **claudex-loop** — Legacy name for the Council loop. Loads the sibling `council` skill.
- **codex-review** — Have Codex review an existing plan while the host runs a bounded revision loop.
- **codex-build** — Have Codex implement a work order and have another family inspect the result.
- **jury** — Legacy `/jury` alias for Council. Loads the sibling `council` skill.
- **claudex-route** — Recommend who should handle a task, then do one scoped handoff when asked.

Copied from [chaseai-yt/council](https://github.com/chaseai-yt/council) v3.0.0, commit `e254e9cb8c26b9974e1a835d37f5a91e75939c36`, MIT. The alias folders stay beside `council` so their relative paths keep working. Copyright (c) 2026 Chase AI. `formats/CONTEXT-FORMAT.md` and `formats/ADR-FORMAT.md` are adapted from Matt Pocock's skills (https://github.com/mattpocock/skills), Copyright (c) 2026 Matt Pocock, MIT. Permission is granted to deal in this software without restriction, provided this copyright notice and permission notice are included. The software is provided as is, without warranty.

Check every build on phones, iPads (both orientations), laptops, and large desktops, in light and dark mode.

## Official copies

Each row is a verbatim copy of the upstream skill, including `SKILL.md` and any helper files. Do not edit those folders in place. Refresh them from the recorded commit.

| Skill | Source | Commit |
| --- | --- | --- |
| supabase | https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase | `c9be0e931b7930f7d02126d04774d904c381e7d7` (2026-10-02, supabase/agent-skills) |
| supabase-postgres-best-practices | https://github.com/supabase/agent-skills/tree/c9be0e931b7930f7d02126d04774d904c381e7d7/skills/supabase-postgres-best-practices | `c9be0e931b7930f7d02126d04774d904c381e7d7` (2026-10-02, supabase/agent-skills) |
| nextjs-on-cloudflare | https://github.com/cloudflare/skills/tree/ff191de7d903788eceaf516a514ae7d3b56b924a/skills/nextjs-on-cloudflare | `ff191de7d903788eceaf516a514ae7d3b56b924a` (2026-11-24, cloudflare/skills) |
| workers-best-practices | https://github.com/cloudflare/skills/tree/ff191de7d903788eceaf516a514ae7d3b56b924a/skills/workers-best-practices | `ff191de7d903788eceaf516a514ae7d3b56b924a` (2026-11-24, cloudflare/skills) |
| `check-compiler-errors`, `control-cli`, `control-ui`, `deslop`, `fix-ci`, `fix-merge-conflicts`, `get-pr-comments`, `loop-on-ci`, `make-pr-easy-to-review`, `new-branch-and-pr`, `review-and-ship`, `run-smoke-tests`, `verify-this`, `weekly-review`, `what-did-i-get-done`, `workflow-from-chats` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/cursor-team-kit/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, cursor-team-kit) |
| `thermo-nuclear-code-quality-review`, `thermo-nuclear-review`, `thermos` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/thermos/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, thermos) |
| `pr-review-canvas` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/pr-review-canvas/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, pr-review-canvas) |
| `continual-learning` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/continual-learning/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, continual-learning) |
| `orchestrate` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/orchestrate/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, orchestrate) |
| `cursor-sdk` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/cursor-sdk/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, cursor-sdk) |
| `create-plugin-scaffold`, `review-plugin-submission` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/create-plugin/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, create-plugin) |
| `add-dictation`, `add-read-aloud`, `add-voice`, `debug-voice` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/grok-voice/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, grok-voice) |
| `cli-for-agents` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/cli-for-agent/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, cli-for-agent) |
| `check-agent-compatibility` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/agent-compatibility/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, agent-compatibility) |
| `docs-canvas` | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/docs-canvas/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, docs-canvas) |
| every folder under `pstack/skills` (60 skills) | https://github.com/cursor/plugins/tree/ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8/pstack/skills | `ecaecf2a4bcdf75d2e0ebfcd3a20dcdbcb2320a8` (cursor/plugins, pstack) |
| `council`, `claudex-loop`, `codex-review`, `codex-build`, `jury`, `claudex-route` | https://github.com/chaseai-yt/council/tree/e254e9cb8c26b9974e1a835d37f5a91e75939c36/skills | `e254e9cb8c26b9974e1a835d37f5a91e75939c36` (2026-12-16, chaseai-yt/council v3.0.0, MIT) |
