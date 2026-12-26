# herd-of-nerds

the brains half of my setup: one place for the skills, instructions and config my coding agents share. claude code, [pi](https://github.com/Shrxmy/my-pi-configs), agy and opencode all read the same skills and `AGENTS.md` from here. the rest is my [claude code](https://claude.com/claude-code) config.

## install

needs node.js 22+ and git. claude code should already be installed and signed in.

```bash
git clone https://github.com/Shrxmy/herd-of-nerds.git
cd herd-of-nerds
node install.mjs
```

restart claude code, then check `/plugin`, `/skills` and `/mcp`.

it's safe to run again:

- files it replaces (`CLAUDE.md`, `settings.json`, etc.) get backed up first as `<file>.bak-<timestamp>`
- `settings.json` gets **merged**, not overwritten. your hooks, permissions and other keys stay, and mine only win where we both set the same key
- skill folders you already have get skipped, and nothing gets moved. links only go where nothing exists yet

## what's in here

- **instructions** (`claude/CLAUDE.md` → `~/.claude/CLAUDE.md`): imports `~/.pi/agent/AGENTS.md` and adapts it to claude code
- **shared coding preferences** (`pi/AGENTS.md` → `~/.pi/agent/AGENTS.md`): pi uses it too, and it's harmless if you don't have pi
- **the other agents' rules**, only for the ones you have installed: `~/.codex/AGENTS.md` links to the shared file. agy and opencode can't `@import`, so `~/.gemini/config/GEMINI.md` and `~/.config/opencode/AGENTS.md` get the shared file pasted in with their own section on the end (`agy/adaptations.md`, `opencode/adaptations.md`). those two get rebuilt on every install, so rerun it after editing `AGENTS.md`
- **settings** (`claude/settings.json` → `~/.claude/settings.json`): opus, high effort, plugins, marketplaces, theme and env vars (mouse clicks and alternate screen off)
- **theme** (`claude/themes/retro-clean.json` → `~/.claude/themes/`): retro clean, a warm dark palette
- **status line** (`claude/claude-statusline.ps1` on Windows, `claude/claude-statusline.sh` on Linux/macOS, plus `claude/claude-teal.omp.json` → `~/.claude/`): two-section bar with folder, git branch, model, effort, a context gauge and cost. needs [oh-my-posh](https://ohmyposh.dev) (and `pwsh` on Windows); prints nothing if oh-my-posh isn't installed
- **skills** (`skills/` → `~/.agents/skills/`): 10 focused, high-signal skills shared by every agent — `/nerd-mode` (6 domain playbooks + named principles), `/handoff`, `/correct`, `/sharpen`, `/summon`, `/moogle-review`, `vibe-security`, `unslop`, `humanizer`, and `reverse-engineer-anything`

### plugins

these install automatically if the `claude` cli is on your PATH:

- superpowers ([obra/superpowers-marketplace](https://github.com/obra/superpowers-marketplace))
- ponytail ([DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail))
- humanizer ([blader/humanizer](https://github.com/blader/humanizer))
- academic-research-skills ([Imbad0202/academic-research-skills](https://github.com/Imbad0202/academic-research-skills))

`reverse-engineer-anything` is bundled, but it runs on [REA](https://github.com/morluto/rea)'s mcp server, so run `npx rea-agents setup` to register that.

`sanity-best-practices` (published by sanity) isn't bundled. grab it separately if you want it.

### one skills folder for every agent

shared skills get installed once into `~/.agents/skills`, which agy and opencode already read. `~/.claude/skills/<name>` links to each one, and `~/.pi/agent/skills` links to the whole folder (if you don't have one already). add or edit a skill in `~/.agents/skills` and every agent sees it.

the one exception is `humanizer`. claude already gets it from the plugin (`/humanizer:humanizer`), so it isn't linked into `~/.claude/skills`. the copy in `~/.agents/skills` is for the other agents.

## /summon

this is where the name comes from. `/summon build <what> in <folder>` works from any agent that can run shell commands (claude code, pi, agy with gemini, opencode), and whichever one you ask becomes the summoner. it plans the work, writes a short brief per task, and hands each task to the cheapest agent that can do it well. each of those gets its own [herdr](https://herdr.dev) tab, opened in the background in your current workspace and named after a final fantasy summon (ifrit, shiva, ramuh, carbuncle, …).

the summoner waits on herdr's state events instead of watching, reviews every diff, re-runs the checks, and only then commits the task. failed work gets sent back once, then escalated (more effort, then a stronger model), then brought to you.

- **tiers** (`roster.toml`): `free` (opencode's free models) → `light`/`normal`/`heavy`/`max` (agy, gemini 4 neon from low to xhigh effort). you can pin any task, like `/summon … Ifrit on heavy, rest is your call`. edit the roster to match the subscriptions you have, and check an entry with `python -I bin/agent.py smoke <tier>`
- **safety**: the agents run unattended, so their briefs forbid git, deploys and credentials and keep each agent to its own files. `bin/scope.py` commits or rolls back only a task's own paths, and `/summon` stops if your project has uncommitted changes or is on `main`/`master`
- **needs**: herdr running, python 3.11+, git, and the harness clis in `roster.toml`. every helper is a python script, so it works the same from bash, powershell or cmd

## /moogle-review

a moogle carries your change to another model and brings back a code review. any harness, any model: `/moogle-review using gemini 4 neon on high using agy`. it works with agy, opencode, pi, claude and codex (codex is untested, i don't have the sub).

the reviewer runs in print mode in an empty temp folder with its tools off where the harness lets me (agy gets a sandboxed terminal instead), so it only sees the snapshot you send. it's **not** a secret scanner though, so never send it credentials.

every completed review is saved first to `.moogle-reviews/<timestamp>_<harness>_<model>.md` in the current project (override with `--out <dir>`). once the file is safely written, `agy` review runs clean up their own ephemeral conversation so chats don't stack (pass `--keep-chat` to keep it; failed runs never delete the chat).

`CLAUDE.md` also has claude ask for one automatic review before finishing big changes (auth, data, apis, multi-file refactors). if you don't name a reviewer it uses `agy gemini-4-neon` on high. if the review fails it says so instead of quietly trying another model.

## /nerd-mode, /handoff, /correct, /sharpen

inspired by lauren tan's [`pstack`](https://github.com/cursor/plugins), rebuilt to work across claude code, pi, agy and codex:

- **`/nerd-mode`**: master router with 6 playbooks (`bugfix`, `feature`, `ui-fix`, `ml-experiment`, `systems-emu`, `refactor`) and named steering principles (`prove-it-works`, `repro-first`, `root-cause`, `elegance-first`, `narrow-diff`, `no-hardcoded-data`, `research-first`, `deslop`). forbids calling a task done from a green build alone.
- **`/handoff`** (and **`/resume`**): standardized `PROGRESS.md` snapshot (branch/sha, verified working, failing repros, next exact step) for lossless switching between harnesses.
- **`/correct`**: turns a recurring bug into a structural guard (types, assertions, regression tests, lint rules) so it can't come back.
- **`/sharpen`**: deepens a vague 1-liner into a 5-line spec card and done check before touching code.

## not in here

machine-specific and private stuff stays out on purpose: credentials, `~/.claude.json`, history, sessions, caches, project memories, `settings.local.json`, and the `herdr` SessionStart hook (herdr installs that itself).

## tests

```bash
node --test test/install.test.mjs test/install-skills.test.mjs
python -m unittest discover -s skills/summon/tests
python -m unittest discover -s skills/moogle-review/tests
```

## uninstall

restore the `*.bak-<timestamp>` files the installer made, delete the skill folders you don't want from `~/.agents/skills/` along with their links in `~/.claude/skills/` (and the `~/.pi/agent/skills` link if the installer made it).

## credits

bundled third-party skills keep their own licenses:

- `vibe-security`: MIT, by Chris Raroque (noted in its `SKILL.md`)
- [`unslop`](https://github.com/heydamir/unslop): CC BY 4.0, by Damir Sokolovsky (`LICENSE` included)
- [`humanizer`](https://github.com/blader/humanizer): MIT, by Siqi Chen (`LICENSE` included)
- `microsoft-foundry`: MIT, by Microsoft ([microsoft/azure-skills](https://github.com/microsoft/azure-skills))
- `reverse-engineer-anything`: MIT, from [morluto/rea](https://github.com/morluto/rea)
- `nerd-mode`, `correct`, `sharpen`: inspired by Lauren Tan's [`pstack`](https://github.com/cursor/plugins) (`/poteto-mode`, `/correct`, `/sharpen`), adapted for cross-harness use

plugins install from their own upstream repos.
