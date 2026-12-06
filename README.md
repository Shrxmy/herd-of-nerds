# herd-of-nerds

The main setup for all my coding agents. Every agent (Claude Code, [pi](https://github.com/Shrxmy/my-pi-configs), agy, opencode) shares the same skills and `AGENTS.md`, and the rest is my [Claude Code](https://claude.com/claude-code) configuration: global instructions, settings, plugins, skills, a custom agent, and an optional bridge that gets a second-opinion code review from GPT through [Pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent).

## Quick start

Requires Node.js 22+ and Git. Claude Code should already be installed and signed in.

```bash
git clone https://github.com/Shrxmy/herd-of-nerds.git
cd herd-of-nerds
node install.mjs
```

Restart Claude Code, then check `/plugin`, `/skills` and `/mcp`.

The installer is safe to re-run:

- Files it replaces (`CLAUDE.md`, `settings.json`, etc.) are backed up first as `<file>.bak-<timestamp>`.
- `settings.json` is **merged**, not overwritten. Your hooks, permissions and other keys stay; this repo's values win only where both set the same key.
- Skill folders you already have are skipped, and nothing is moved: links are only added where nothing exists yet.

## What's included

| Path | Installs to | What it is |
| --- | --- | --- |
| `claude/CLAUDE.md` | `~/.claude/CLAUDE.md` | Global instructions. Imports `~/.pi/agent/AGENTS.md` and adapts it to Claude Code. |
| `pi/AGENTS.md` | `~/.pi/agent/AGENTS.md` | Shared coding preferences (also used by Pi, harmless without it). |
| `claude/settings.json` | `~/.claude/settings.json` | Opus, high effort, plugins, marketplaces, theme, env vars (mouse clicks and alternate screen off), and the pi-review tool permissions. |
| `claude/themes/retro-clean.json` | `~/.claude/themes/` | Custom "Retro Clean" color theme (warm dark palette). |
| `claude/claude-statusline.ps1`, `claude/claude-teal.omp.json` | `~/.claude/` | **Windows only.** Two-line status line: folder, git branch, model, effort, context gauge and cost. Needs PowerShell 7 (`pwsh`) and [oh-my-posh](https://ohmyposh.dev) (`winget install JanDeDobbeleer.OhMyPosh`). |
| `claude/agents/gpt-reviewer.md` | `~/.claude/agents/` | Subagent that requests one GPT review via the pi-review MCP server. |
| `skills/` | `~/.agents/skills/` | 26 shared skills (API design, refactoring, data/ML, docs, security audit, UI polish, humanizer, Microsoft Foundry, reverse engineering, `/summon`, …), kept in one folder that every agent can use (see below). |
| `integrations/pi-review/` | `~/.pi/agent/integrations/claude-code/` | Optional MCP bridge for GPT reviews (see below). |

### Plugins

Installed automatically when the `claude` CLI is on your PATH:

| Plugin | Source |
| --- | --- |
| superpowers | [obra/superpowers-marketplace](https://github.com/obra/superpowers-marketplace) |
| ponytail | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) |
| humanizer | [blader/humanizer](https://github.com/blader/humanizer) |
| academic-research-skills | [Imbad0202/academic-research-skills](https://github.com/Imbad0202/academic-research-skills) |

The `reverse-engineer-anything` skill is bundled, but it drives [REA](https://github.com/morluto/rea)'s MCP server: run `npx rea-agents setup` to register it.

Not bundled: the `sanity-best-practices` skill (published by Sanity); install it separately if you want it.

### One skills folder for every agent

Shared skills are installed once into `~/.agents/skills`, which agy and opencode read natively. `~/.claude/skills/<name>` links to each one, and `~/.pi/agent/skills` links to the whole folder (if you don't already have one). Add or edit a skill in `~/.agents/skills` and every tool sees it. The one exception is `humanizer`: Claude already gets it from the humanizer plugin (`/humanizer:humanizer`), so it isn't linked into `~/.claude/skills`. The copy in `~/.agents/skills` is for the other agents.

## /summon: one agent as the brain, others as the hands

`/summon build <what> in <folder>` works from any agent that can run shell commands: Claude Code, pi, agy (Gemini), opencode. The agent you ask becomes the Summoner. It plans the work, writes a short brief per task, and hands each task to the cheapest agent that can do it well. Each of those agents runs in its own [herdr](https://herdr.dev) tab, opened in the background in your current workspace and named after a summon (Ifrit, Shiva, Ramuh, Carbuncle, …). The Summoner waits on herdr's state events instead of watching, reviews every diff, re-runs the checks, and only then commits the task. Failed work is sent back once, then escalated (more effort, then a stronger model), then brought to you.

- **Tiers** in `roster.toml`: `free` (opencode's free models) → `light`/`normal`/`heavy`/`max` (agy, Gemini 4 Neon from low to xhigh effort). You can pin any task: `/summon … Ifrit on heavy, rest is your call`. Edit the roster to match the subscriptions you have, and check an entry with `python -I bin/agent.py smoke <tier>`.
- **Safety:** agents run unattended, so briefs forbid git/deploy/credentials and limit each agent to its files; `bin/scope.py` commits or rolls back only a task's own paths, and `/summon` stops if your project has uncommitted changes or is on `main`/`master`.
- **Needs:** herdr running, Python 3.11+, git, and the harness CLIs in `roster.toml`. Every helper is a Python script, so it works the same from bash, PowerShell or cmd.

## Optional: GPT second-opinion reviews

`CLAUDE.md` tells Claude to get one independent GPT review before finishing substantial changes (auth, data, APIs, multi-file refactors). This needs:

1. [Pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent) installed globally and logged in to the `openai-codex` provider (uses your ChatGPT plan allowance).
2. Then:

   ```bash
   node install.mjs --with-gpt-review
   # if Pi isn't found automatically:
   node install.mjs --with-gpt-review --pi-cli /path/to/pi-coding-agent/dist/bundle/cli.js
   ```

This copies the bridge, writes its `config.json`, installs its dependencies and registers the `pi-review` MCP server at user scope.

Without it, Claude says the GPT review did not complete and does a Claude-only review instead. If you don't want that behaviour, delete the GPT bullets from `~/.claude/CLAUDE.md`.

The bridge only sends the code snapshot Claude passes it. The GPT side runs with no tools, file access or shell, and nothing GPT outputs is executed. It is **not** a secret scanner, so never pass it credentials.

## Not included

Machine-specific or private files are left out on purpose: credentials, `~/.claude.json`, history, sessions, caches, project memories, `settings.local.json`, and the `herdr` SessionStart hook (it's installed by herdr itself).

## Tests

```bash
node --test test/install.test.mjs test/install-skills.test.mjs
python -m unittest discover -s skills/summon/tests
# bridge (after installing it; one test reads the installed config.json)
cd ~/.pi/agent/integrations/claude-code && pnpm install && pnpm test
```

## Uninstall

Restore the `*.bak-<timestamp>` files the installer created, delete the skill folders you don't want from `~/.agents/skills/` along with their links in `~/.claude/skills/` (and the `~/.pi/agent/skills` link if the installer created it), and run `claude mcp remove pi-review --scope user` if you installed the bridge.

## Licenses

Bundled third-party skills keep their own licenses (for example, `vibe-security` is MIT by Chris Raroque, as noted in its `SKILL.md`, [`unslop`](https://github.com/heydamir/unslop) is CC BY 4.0 by Damir Sokolovsky, with its `LICENSE` included, [`humanizer`](https://github.com/blader/humanizer) is MIT by Siqi Chen, with its `LICENSE` included, `microsoft-foundry` is MIT by Microsoft ([microsoft/azure-skills](https://github.com/microsoft/azure-skills)), and `reverse-engineer-anything` is MIT from [morluto/rea](https://github.com/morluto/rea)). Plugins are installed from their upstream repos.
