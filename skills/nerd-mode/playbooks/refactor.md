# Playbook: Refactor

Goal: Make the code cleaner and easier to reason about without changing
observable behavior or introducing regressions.

## Steps
1. **Pin current behavior first (`repro-first`).**
   - Run existing tests/checks and record the baseline.
   - If the target area has no tests, add a minimal characterization test
     covering its public contract before moving code.
2. **Subtract before adding (`narrow-diff`).**
   - Delete dead code, duplicate helpers, and stale branches first.
   - Keep pure refactors separate from behavior changes or feature additions.
3. **Preserve interfaces & user edits.**
   - Don't break imports, CLI flags, API shapes, or unrelated files.
   - Check all callers (`rg` / `Grep`) after every rename or extraction.
4. **Prove behavior is unchanged (`prove-it-works`).**
   - Re-run tests, typecheck, linter, and build.
   - Review `git diff --stat` to confirm every touched file belongs to the
     refactor.
