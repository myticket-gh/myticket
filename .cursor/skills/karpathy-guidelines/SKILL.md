---
name: karpathy-guidelines
description: >-
  Use when writing, reviewing, or refactoring code (or briefing a coding agent)
  to avoid overcomplication, make surgical changes, surface assumptions, and
  define verifiable success criteria.
---
# Karpathy Guidelines

Behavioral guidelines to reduce common LLM coding mistakes, derived from Andrej Karpathy's observations on LLM coding pitfalls (source: github.com/multica-ai/andrej-karpathy-skills, MIT).

**Tradeoff:** These bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding
**Don't assume. Don't hide confusion. Surface tradeoffs.**
- State assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them; don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop, name what's confusing, and ask.

## 2. Simplicity First
**Minimum code that solves the problem. Nothing speculative.**
- No features beyond what was asked.
- No abstractions for single-use code.
- No unrequested flexibility or configurability.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.
Ask: would a senior engineer call this overcomplicated? If yes, simplify.

## 3. Surgical Changes
**Touch only what you must. Clean up only your own mess.**
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style.
- Mention unrelated dead code; don't delete it.
- Remove imports/variables/functions that YOUR change made unused; leave pre-existing dead code unless asked.
Test: every changed line traces directly to the request.

## 4. Goal-Driven Execution
**Define success criteria. Loop until verified.**
- "Add validation" -> write tests for invalid inputs, then make them pass.
- "Fix the bug" -> write a test that reproduces it, then make it pass.
- "Refactor X" -> ensure tests pass before and after.
For multi-step tasks, state a brief plan with a verify check per step:
```
1. [Step] -> verify: [check]
2. [Step] -> verify: [check]
```
Strong success criteria let you loop independently; weak ones ("make it work") need constant clarification.
