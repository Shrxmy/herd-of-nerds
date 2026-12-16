# Playbook: Feature

Goal: Ship a complete, end-to-end feature without forgotten requirements or
half-wired UI.

## Steps
1. **Lock the contract.**
   - List the exact acceptance criteria and edge cases before coding:
     - Auth / role boundaries (who can see/do this?)
     - Empty, loading, and error states
     - Pagination / filtering / sorting (if rendering a list/table)
     - Persistence across reload and re-login
     - Zero hardcoded values (`no-hardcoded-data`)
   - If anything material is ambiguous, ask 1–3 concise questions (or run
     `/sharpen`).
2. **Model data & boundaries first (`model-data-first`).**
   - Define types/schema, API contract, and state ownership before writing UI.
3. **Build in verifiable slices (`narrow-diff`).**
   - Backend/data layer first (with focused tests), then UI wired to real data.
   - Match the existing design language and components—no unrequested redesigns.
4. **Verify end-to-end (`prove-it-works`).**
   - Exercise the full flow: create/edit/delete -> persistence -> page reload ->
     error case.
   - Check browser console/network if web, plus project lint/typecheck/tests.
5. **Independent review (substantial changes).**
   - For auth, persistence, payments, APIs, or multi-file flows, run
     `moogle-review` once before finalizing.
