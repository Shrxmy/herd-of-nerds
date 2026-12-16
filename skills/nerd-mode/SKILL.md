---
name: nerd-mode
description: >-
  Master engineering router and verification harness inspired by Lauren Tan's
  pstack (/poteto-mode). Use when starting any non-trivial bugfix, feature, UI
  fix, ML/thesis experiment, emulator/systems task, or refactor—or when the user
  invokes /nerd-mode or cites a steering principle (prove-it-works, repro-first,
  root-cause, narrow-diff, no-hardcoded-data, deslop). Routes to a focused
  playbook, pins a concrete Done Check before editing, and forbids declaring
  victory from a green build alone.
---

# /nerd-mode

A green build or passing typecheck only proves the code compiles—not that it
solves the user's problem. `/nerd-mode` is the front door that turns a casual
goal into a verified, regression-free change.

> Inspired by Lauren Tan's [`pstack`](https://github.com/cursor/plugins)
> (`/poteto-mode`), adapted for cross-harness use (Claude Code, Pi, AGY, Codex).

## Step 1: Classify & Load One Playbook

Match the user's request to **one** playbook in `playbooks/` and read it before
editing any code:

| Task | Playbook | When to pick |
|---|---|---|
| Bug / regression / error | `playbooks/bugfix.md` | Broken behavior, stack trace, console error, "still broken", wrong data |
| New capability / endpoint / flow | `playbooks/feature.md` | Adding user-facing features, APIs, forms, auth/db flows |
| Visual / layout / interactive UI | `playbooks/ui-fix.md` | Broken buttons, modal overflow, styling, hydration, responsive layout |
| ML / thesis / data experiment | `playbooks/ml-experiment.md` | Model training, ablations, cross-val, notebooks, figures/tables |
| Emulator / low-level / systems | `playbooks/systems-emu.md` | C/C++/Rust, PS Vita / Switch / GB / DS emulators, shaders, GPU/CPU/MMIO |
| Structural cleanup | `playbooks/refactor.md` | Modularizing, renaming, removing dead code without changing behavior |

If the request is a vague 1-liner with ambiguous acceptance criteria, run the
`sharpen` skill first (15-second alignment) before touching files.

## Step 2: Pin the Done Check (Before Writing Code)

State a **concrete, observable Done Check** up front—what you will *run or
observe* after editing to prove the change works:
- **Bugfix:** exact failing repro command or browser flow that fails before and
  passes after.
- **UI:** live rendered app check via browser tool (`claude-in-chrome` or
  `pi-browser-use`) with zero console/hydration errors and clean layout.
- **Feature:** end-to-end flow check (UI/API -> persistence -> reload) + edge
  cases.
- **ML:** dataset/split sanity check + logged metrics/artifacts + rendered plot
  inspection.
- **Systems/Emu:** spec citation + deterministic test ROM / unit test / frame or
  register trace + zero compiler warnings.

If you cannot run the Done Check (e.g., missing credentials or hardware), say so
**explicitly** before starting and name the exact manual verification step.

## Step 3: Execute Under Named Principles

Read `principles.md` when needed. The user can steer you at any time by citing a
principle name directly:

- **`prove-it-works`** — Run the Done Check and show real output/observation.
  Never say "should work" or stop at `tsc`/`build`.
- **`repro-first`** — Reproduce the failure *before* editing code.
- **`root-cause`** — Fix the underlying invariant, not the symptom. If this bug
  can recur, consider running `/correct` to add a structural guard.
- **`narrow-diff`** — Keep edits scoped to the task. Preserve user edits and
  existing visual language.
- **`no-hardcoded-data`** — Never leave stub/demo/hardcoded values in UI,
  dashboards, or APIs unless explicitly requested as fixtures.
- **`elegance-first`** — Priority #1: speed, app lightness, responsiveness,
  correctness, minimal bugs, zero/minimal deps, 0 warnings, no lazy
  `.unwrap()`/`panic!`.
- **`research-first`** — For hardware specs, binary formats, or unfamiliar APIs,
  verify primary docs before guessing, and credit upstream projects cleanly.
- **`deslop`** — Zero AI filler in code, comments, or UI. Comment like a human
  explaining the *why* (quirks/edge cases). Pair with `unslop` for UI and
  `humanizer` for prose.

## Step 4: Exit Gate (Mandatory)

Before replying "done":
1. **Re-run the Done Check** and report actual evidence (command + result,
   browser/console check, or artifact check).
2. **Audit your diff** (`git diff --stat` / `git diff`) for unintended edits,
   leftover debug logs, or hardcoded values.
3. **Cross-harness check:** If `PROGRESS.md` exists in the repo (or this is a
   multi-session task), update it via the `handoff` format so the next harness
   can resume cleanly.
