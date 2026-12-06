# herd-of-nerds

the brains half of my setup: one place for the skills, instructions and config my coding agents share. claude code, [pi](https://github.com/Shrxmy/my-pi-configs), agy and opencode all read the same skills and `AGENTS.md` from here. the rest is my [claude code](https://claude.com/claude-code) config, plus an optional bridge that gets claude a second-opinion code review from gpt through [pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent).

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
- **settings** (`claude/settings.json` → `~/.claude/settings.json`): opus, high effort, plugins, marketplaces, theme, env vars (mouse clicks and alternate screen off), and the pi-review tool permissions
- **theme** (`claude/themes/retro-clean.json` → `~/.claude/themes/`): retro clean, a warm dark palette
- **status line** (`claude/claude-statusline.ps1`, `claude/claude-teal.omp.json` → `~/.claude/`): windows only. two lines with folder, git branch, model, effort, a context gauge and cost. needs powershell 7 (`pwsh`) and [oh-my-posh](https://ohmyposh.dev) (`winget install JanDeDobbeleer.OhMyPosh`)
- **gpt-reviewer agent** (`claude/agents/gpt-reviewer.md` → `~/.claude/agents/`): a subagent that asks for one gpt review through the pi-review mcp server
- **skills** (`skills/` → `~/.agents/skills/`): 26 of them (api design, refactoring, data/ml, docs, security audits, ui polish, humanizer, microsoft foundry, reverse engineering, `/summon`, …), in one folder every agent can use
- **pi-review bridge** (`integrations/pi-review/` → `~/.pi/agent/integrations/claude-code/`): optional, see below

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

## gpt reviews (optional)

`CLAUDE.md` tells claude to get one independent gpt review before finishing big changes (auth, data, apis, multi-file refactors). for that you need:

1. [pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent) installed globally and logged in to the `openai-codex` provider (it uses your chatgpt plan allowance)
2. then:

   ```bash
   node install.mjs --with-gpt-review
   # if Pi isn't found automatically:
   node install.mjs --with-gpt-review --pi-cli /path/to/pi-coding-agent/dist/bundle/cli.js
   ```

that copies the bridge, writes its `config.json`, installs its dependencies and registers the `pi-review` mcp server at user scope.

without it, claude says the gpt review didn't complete and does a claude-only review instead. if you don't want that, delete the gpt bullets from `~/.claude/CLAUDE.md`.

the bridge only sends the code snapshot claude gives it. the gpt side gets no tools, file access or shell, and nothing it says gets executed. it's **not** a secret scanner though, so never pass it credentials.

## not in here

machine-specific and private stuff stays out on purpose: credentials, `~/.claude.json`, history, sessions, caches, project memories, `settings.local.json`, and the `herdr` SessionStart hook (herdr installs that itself).

## tests

```bash
node --test test/install.test.mjs test/install-skills.test.mjs
python -m unittest discover -s skills/summon/tests
# bridge (after installing it; one test reads the installed config.json)
cd ~/.pi/agent/integrations/claude-code && pnpm install && pnpm test
```

## uninstall

restore the `*.bak-<timestamp>` files the installer made, delete the skill folders you don't want from `~/.agents/skills/` along with their links in `~/.claude/skills/` (and the `~/.pi/agent/skills` link if the installer made it), and run `claude mcp remove pi-review --scope user` if you installed the bridge.

## credits

bundled third-party skills keep their own licenses:

- `vibe-security`: MIT, by Chris Raroque (noted in its `SKILL.md`)
- [`unslop`](https://github.com/heydamir/unslop): CC BY 4.0, by Damir Sokolovsky (`LICENSE` included)
- [`humanizer`](https://github.com/blader/humanizer): MIT, by Siqi Chen (`LICENSE` included)
- `microsoft-foundry`: MIT, by Microsoft ([microsoft/azure-skills](https://github.com/microsoft/azure-skills))
- `reverse-engineer-anything`: MIT, from [morluto/rea](https://github.com/morluto/rea)

plugins install from their own upstream repos.
