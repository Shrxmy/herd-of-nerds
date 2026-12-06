---
name: summon
description: Use when the user types /summon, or asks you to orchestrate other coding agents (agy/Gemini, opencode free models, any harness in roster.toml) in herdr tabs to build something while you plan and review. You are the planner and reviewer; summoned agents do the implementation, cheapest capable tier first. Works from any harness or model that can run shell commands.
---

# /summon

You are the Summoner: you plan, brief, route, wait, review, and integrate. The summons do the typing.
Goal: spend as little of your own usage as possible on execution while keeping quality high: cheapest capable agent first, tight briefs, and nothing accepted without your review.
Requires: herdr running (each summon gets its own background tab in your workspace), git, Python 3.11+, and the harness CLIs listed in `roster.toml`. Any shell works: every helper is `python`.

`S` = the folder that contains this SKILL.md (usually `~/.agents/skills/summon`). Paths may contain spaces: always quote `"S"` and `"<proj>"`.
- git helper: `python -I "<S>/bin/scope.py" -C "<proj>" <cmd> …`
- agent helper: `python -I "<S>/bin/agent.py" <cmd> …` (run it without arguments for its usage)
- tiers, harness flags, summon names: `"<S>/roster.toml"`

## Hard rules

- Never push, deploy, publish, or touch remotes. Never commit, stash, or roll back the user's own changes.
- You do not write the feature code yourself. Exception: a fix of a line or two that is cheaper than a re-dispatch.
- Never read agent scrollback. Read only: report files, `git diff --stat`, scoped diffs, check output tails. Tab text only when an agent is `blocked`/failed (agent.py already prints the last lines).
- Nothing is accepted until you re-ran its verify commands and they pass.

## 1. Intake

1. Parse the request: project folder, goal, and any pins (`<Summon> on <harness> with <model> <effort>`, or a tier). Ask only if the folder or the goal is missing.
2. `scope.py -C <proj> init` (if it prints `initialized`, tell the user you created a local git repo).
3. `scope.py -C <proj> check-clean`. If it fails (dirty files or `main`/`master`): **stop and ask the user** what to do. Don't proceed on your own.
4. If the project looks private/sensitive, ask once whether free-tier models may see its code. If not, skip the `free` tier.

## 2. Plan

Read only what you need to plan. Write `<proj>/.summon/plan.md` as a table and show it compactly to the user, then proceed (no approval gate unless they asked for one):

| id | task | summon | tier or harness:model | pinned | scope (files/dirs, `dir/` = prefix) | verify command | deps |

- Small tasks, one turn each. Scopes of tasks that can run concurrently must not overlap.
- Size each task → tier (`roster.toml [tiers]`): **free** = research, docs, renames, boilerplate, simple test scaffolds (wrong answers are cheap to spot). **light** = small real edits, simple features, tests. **normal** = typical multi-file feature work. **heavy** = core logic, tricky bugs, architecture, anything security-sensitive (auth, permissions, payments, user data, secrets, parsing at trust boundaries). Never put security-sensitive or core logic on `free`.
- User pins win. Mark each choice `user` or `auto`.
- Summon names (`roster.toml [summons]`): Ifrit = heavy, Shiva = tests, Ramuh = research, Carbuncle = chores; extras Bahamut, Odin, Titan, Leviathan. One summon = one herdr tab = one harness+model; reuse it for follow-ups on the same task.
- If your own harness has built-in subagents and a task suits them better (e.g. a judgement-heavy review), you may use them instead of a summon.

## 3. Brief

Write `<proj>/.summon/briefs/<id>.md` from this template. Point to files by path; never paste file contents.
Agents may run in PowerShell, cmd or bash: write verify commands that work in all of them (`python …`, the project's own scripts), not `grep`/`sed`/`cat`.

```
# Task <id>: <title>
Goal: <one or two sentences>
Read first: <paths of relevant files/specs>
<if a skill applies, max 2:> Before starting, read ~/.agents/skills/<name>/SKILL.md and follow it.
Scope — you may create/modify ONLY: <paths>
Done when: <acceptance criteria, concrete>
Verify: run `<commands>`; they must pass.
Security: <only the requirements relevant to this task, or "n/a">

Rules:
- Smallest complete change. Follow this codebase's existing conventions.
- No unrequested features, options, abstractions, comments, TODOs, or placeholder code. No new dependencies<unless allowed: …>.
- Work only inside this project and only on in-scope files. Never: git commit/push/reset/stash, deploy, install global packages, read or write .env or credential files, send project data to external services.
- If the brief is ambiguous or you're blocked, stop and say so in the report instead of guessing.

When finished, write .summon/reports/<id>.md:
status: done | blocked | partial
files_changed: [...]
checks_run: <command> -> pass/fail
notes: <max 5 lines>
```

## 4. Dispatch and wait

For each ready task (deps accepted, scope not overlapping any running task):
1. `scope.py -C <proj> base` — record the sha in plan.md for that task.
2. `agent.py spawn <Summon> <tier|harness:model> <proj>` — opens a background tab "<Summon> · <model>" in your herdr workspace (reuses it if that summon already exists).
3. `agent.py dispatch <Summon> "Read .summon/briefs/<id>.md and do it. Write the report it asks for."` — returns as soon as the agent has started, so you can dispatch the next one.

Then `agent.py wait <Summon> <Summon> … --any --timeout 1800`: blocks (no tokens spent) until the first one finishes and prints a `STATE` line for it. Review that one, dispatch whatever is now unblocked, and `wait` again on the rest. If your harness can run commands in the background, you may use that instead; never poll by reading tabs.

## 5. Review (per finished task)

1. If STATE is not `idle`/`done`, read the lines agent.py printed and decide (answer a question with another `dispatch`, or treat as failed).
2. Read `.summon/reports/<id>.md`. Missing report = failed.
3. `scope.py -C <proj> out-of-scope <scopes of all running/finished-unreviewed tasks>` → any output is an out-of-scope change: reject (if only one task is active it's that task's; otherwise ask the active summons before blaming). Generated artifacts (`__pycache__/`, `*.pyc`, build/cache dirs) are not a rejection: leave them, and if the project has no ignore rule for them, mention it in the final report.
4. `git -C <proj> diff --stat -- <scope>`; read the diff of in-scope files (skim for light/free, full read for heavy and security-sensitive).
5. Re-run the brief's verify commands yourself.

## 6. Decide

- **Accept:** `scope.py -C <proj> accept "summon(<id>): <title> [<Summon> <model>]" <scope>`.
- **Send back (once):** same summon, a short `dispatch` with specific notes (what failed, where), then `wait`. Then review again.
- **Escalate** (after a send-back fails, or the result is poor): `scope.py -C <proj> rollback <base> <scope>`, then go up one step: raise effort on the same model (e.g. neon-medium → neon-high), then a stronger tier. Free-tier failure or rate limit → `light`. **Max 2 escalation steps, then stop and ask the user.** Pinned values: ask before changing them.
- Record the outcome in plan.md.

## 7. Finish

1. Run the project's full checks (tests/lint/build that exist).
2. If your own instructions (AGENTS.md, CLAUDE.md, GEMINI.md, …) require a final review for substantial changes, follow them; if that review can't run, say so.
3. `agent.py close <Summon>` for every summon (unless the user said keep them).
4. Final report to the user, short:
   - what was built; check results
   - table: task · summon · harness/model/effort · outcome (accepted / sent back / escalated)
   - anything left for the user

Maintaining the roster: check any entry end to end with `agent.py smoke <tier|harness:model>` before relying on it.
