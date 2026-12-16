---
name: sharpen
description: >-
  Deepen a vague or short prompt into crisp acceptance criteria, edge cases, and
  a concrete Done Check before touching code. Inspired by Lauren Tan's pstack
  (/sharpen). Use when a request is underspecified ("fix this", "add dashboard
  metrics", "make it work") or when the user invokes /sharpen.
---

# /sharpen

Short prompts are great for speed, terrible when they cause 3 rounds of
"that's not what I meant" or "you forgot pagination." `/sharpen` deepens the
task in 15 seconds *without* turning it into a bloated discovery interview.

> Inspired by Lauren Tan's [`pstack`](https://github.com/cursor/plugins)
> (`/sharpen`).

## Workflow

1. **Inspect the codebase first.**
   - Answer everything you can from existing code, routes, schemas, and sibling
     components before asking the user a single question.
2. **Draft a 5-line Spec Card:**
   - **Goal:** 1 sentence stating the exact user-visible outcome.
   - **In Scope:** concrete behaviors to implement or fix.
   - **Edge Cases / Invariants:** auth/roles, empty/error states, pagination,
     reload/re-login persistence, zero hardcoded data.
   - **Out of Scope:** what you will *not* touch (`narrow-diff`).
   - **Done Check:** exact command, test, or live browser check that proves it
     works.
3. **Ask only blocking questions (0–3 max).**
   - If the codebase makes the answer obvious, state your assumption and go.
   - Only pause to ask when a decision materially changes the UX, data model, or
     security boundary.
4. **Hand off directly into `/nerd-mode`** (or execute immediately once
   confirmed).
