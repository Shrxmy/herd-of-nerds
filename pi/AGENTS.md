# Shared Engineering Principles

Universal workflow contract shared across Pi, Claude Code, AGY, and Codex.
For non-trivial tasks, load `nerd-mode` to route to the right playbook and Done
Check; use `handoff` when switching harnesses.

## Core Principles (Named Steering Guardrails)

- **`prove-it-works`:** A green build or typecheck only proves syntax—not that
  it works. Verify against real runtime behavior (focused tests, CLI output, API
  response, or live browser check via `pi-browser-use` / `claude-in-chrome` with
  console errors inspected). Report what passed and what could not be verified;
  never claim "done" or "should work" without evidence.
- **`repro-first`:** Reproduce a bug (failing test, error output, or live flow)
  before editing code. Re-run the exact repro after fixing.
- **`root-cause`:** Fix the broken invariant (stale auth/session cache, race,
  missing guard, wrong data source), not the symptom. Check sibling paths. If a
  bug recurs, use `correct` to add a structural guard.
- **`narrow-diff`:** Scope changes strictly to the request. Preserve existing
  behavior, visual language, screenshots/references, and pre-existing user
  edits. Review `git diff` before finishing.
- **`no-hardcoded-data`:** Never leave mock/demo/hardcoded values in production
  dashboards, tables, or APIs unless explicitly requested as test fixtures.
- **`elegance-first` (Priority #1):** Optimize for speed, app lightness,
  responsiveness, correctness, and minimal bugs. Code like a real systems
  engineer—idiomatic, intentional, tight, and easy to reason about. Avoid
  bloated dependencies, unnecessary abstractions, compiler/linter warnings, and
  lazy `.unwrap()`/`panic!` in production paths.
- **`research-first`:** For hardware specs, emulator internals, binary formats,
  or unfamiliar APIs, verify primary docs/reference repos before guessing.
  Always credit upstream open-source projects and authors clearly when building
  on or interoperating with their formats or tools.
- **`deslop` & human voice:** Zero AI filler or boilerplate. Write comments
  naturally and conversationally—like an experienced dev explaining a tricky
  quirk to a friend (light humor or the occasional `haha` is fine when a spec
  or hardware quirk is genuinely weird). Explain the *why*, never narrate the
  obvious.

## Operational Defaults

- **Context & Handoffs:** Read project instructions (`CLAUDE.md`, `AGENTS.md`,
  `PROGRESS.md`, `INFO.md`) before changing code. When ending a multi-session
  task or switching harnesses, update `PROGRESS.md` using the `handoff` format.
- **Align Without Interviews:** For ambiguous or substantial work, run `sharpen`
  (or ask 1–3 blocking questions) before coding. Don't turn clear small tasks
  into an interview.
- **Backend & Data Flows:** Verify the full request -> auth -> storage ->
  response -> UI state flow, including reload/re-login and idempotency. Prefer
  observable errors over silent success.
- **Environment & Safety:** Prefer `pnpm` for JS/TS unless the repo clearly uses
  another manager. Match the host OS shell (Windows/Git Bash/WSL, Linux, or
  macOS) and watch cross-boundary paths. Ask before destructive data ops,
  credential/account changes, or production/cost-bearing deploys.
- **Delegation:** Delegate independent tasks to native subagents (or `/summon`
  for multi-tier work) using the active harness's configured model/effort—never
  hardcode stale model IDs. For `moogle-review`, never silently retry or fall
  back.
- **Concise Output:** End with outcome, key files, verification evidence, and
  any remaining risks or manual steps.
