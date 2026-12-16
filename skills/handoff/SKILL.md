---
name: handoff
description: >-
  Standardized cross-harness session handoff and resume protocol (/handoff and
  /resume) using PROGRESS.md. Use whenever switching between Claude Code, Pi,
  AGY, or Codex, ending a long session, hitting rate limits, or resuming a
  project where another agent left off. Eliminates context amnesia and chat-log
  spelunking.
---

# /handoff & /resume

Switching between Claude Code, Pi, AGY, and Codex should take 5 seconds, not
10 turns of digging through JSONL logs. This skill defines one tight
`PROGRESS.md` contract every harness reads and writes.

## `/handoff` (Writing the Snapshot)

When ending a session, hitting a quota/context limit, or preparing to switch
harnesses, update `PROGRESS.md` in the repo root (create it if missing) with
this exact structure—keep it under ~80 lines, factual, and zero fluff:

```markdown
# Progress

- **Updated:** YYYY-MM-DD HH:MM (harness: claude | pi | agy | codex)
- **Branch / Commit:** `<branch>` @ `<short-sha>` (clean | dirty)
- **Goal:** <1-2 sentence current objective>

## Verified Working
- <Feature/fix> — verified via `<exact command or browser/runtime check>`

## Broken / In Progress
- <Exact failing symptom>
  - **Repro:** `<exact command, URL, or steps>`
  - **Suspected cause / leads:** <file:line or hypothesis>

## Key Files Touched
- `path/to/file` — <what changed and why>

## Next Exact Step
1. <First concrete action the next agent should take>
2. <Second action, if applicable>

## Decisions & Constraints (Do Not Regress)
- <Hard constraint, user preference, or already-rejected approach>
```

Rules for `/handoff`:
1. Run `git status -sb` and `git log -1 --oneline` so branch/SHA/dirty state are
   real, never guessed.
2. Separate **Verified Working** (actually run/observed) from **Broken / In
   Progress**—never list unverified edits as working.
3. Never write secrets, tokens, or `.env` values into `PROGRESS.md`.

## `/resume` (Picking Up Cleanly)

When asked to continue where another agent left off:
1. Read `PROGRESS.md` (and `INFO.md` / `CLAUDE.md` / `AGENTS.md` if present).
2. Run `git status -sb` and `git diff --stat` to verify the workspace matches
   the handoff snapshot.
3. If `PROGRESS.md` has a failing repro under **Broken / In Progress**, run it
   first to confirm current state.
4. Report a 3–5 line status summary ("Here's where we are, here's step 1") and
   proceed immediately—do not waste turns reading old chat JSONL files unless
   `PROGRESS.md` is missing or stale.
