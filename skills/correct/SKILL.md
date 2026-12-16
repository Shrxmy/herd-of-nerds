---
name: correct
description: >-
  Turn a recurring bug or agent mistake into a structural guarantee so it cannot
  happen again. Inspired by Lauren Tan's pstack (/correct). Use when the same
  bug, broken UI state, missing check, or agent mistake happens more than once,
  or when the user invokes /correct.
---

# /correct

Patching the same bug twice means the codebase (or workflow) makes the mistake
too easy to repeat. Don't just fix the instance—make the bug class structurally
impossible.

> Inspired by Lauren Tan's [`pstack`](https://github.com/cursor/plugins)
> (`/correct`).

## Workflow

1. **Name the recurring failure class.**
   - Don't describe only the symptom ("org profile showed wrong user").
   - Name the broken invariant ("auth sign-out didn't clear cached org state, so
     re-login read stale data").
2. **Pick the strongest structural guard** (prefer higher on this ladder):
   1. **Type / Schema constraint** — Make invalid states unrepresentable in
      TypeScript/Rust/Python types or DB constraints.
   2. **Runtime invariant / assertion** — Fail loudly at the boundary instead of
      silently rendering stale/wrong data.
   3. **Automated regression test** — A fast, deterministic test that fails if
      the bug returns.
   4. **Linter / CI / build rule** — Ban the footgun pattern repo-wide (e.g.,
      hardcoded demo values, unchecked `.unwrap()`, missing auth guard).
   5. **Project rule (`AGENTS.md` / `CLAUDE.md`)** — Only when code/tests truly
      cannot enforce it; keep it to 1 sharp line.
3. **Audit siblings.**
   - Search the repo (`rg` / `Grep`) for other places that share the same
     pattern and fix them in the same pass.
4. **Prove the guard catches it (`prove-it-works`).**
   - Verify the new test/type/lint rule actually fails against the broken
     behavior and passes with the fix.
