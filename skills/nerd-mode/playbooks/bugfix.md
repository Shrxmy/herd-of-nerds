# Playbook: Bugfix

Goal: Kill the bug permanently on the first pass—no "still broken" ping-pong.

## Steps
1. **Repro first (`repro-first`).**
   - Capture the exact failure: failing test, CLI command, API call, or live
     browser flow (`claude-in-chrome` or `pi-browser-use`).
   - Record the exact error, console output, or broken state.
2. **Trace to root cause (`root-cause`).**
   - Read the full path end-to-end (UI -> request -> auth/session -> DB/storage
     -> response -> state update).
   - Check common repeat culprits: stale auth/session cache after logout/login,
     missing permission rules, duplicate form/queue submissions, Next.js
     hydration mismatches, stale `.next` cache.
   - Check sibling code paths for the same bug.
3. **Fix cleanly (`narrow-diff`).**
   - Fix the broken invariant, not a surface workaround.
   - Add a regression test (or structural guard via `/correct`) whenever
     practical.
4. **Prove it works (`prove-it-works`).**
   - Re-run the exact repro from Step 1 and confirm it passes.
   - For web/UI bugs: reload the page, check browser console for zero errors,
     and test the adjacent user flow (e.g., sign out -> sign back in).
   - Run focused tests + project build/lint.
