# Claude Code setup

My personal [Claude Code](https://claude.com/claude-code) configuration: global instructions, settings, plugins, skills, a custom agent, and an optional bridge that gets a second-opinion code review from GPT through [Pi](https://www.npmjs.com/package/@earendil-works/pi-coding-agent).

## Quick start

Requires Node.js 22+ and Git. Claude Code should already be installed and signed in.

```bash
git clone https://github.com/Shrxmy/claude-code-setup.git
cd claude-code-setup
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
| `skills/` | `~/.agents/skills/` | 23 shared skills (API design, refactoring, data/ML, docs, security audit, UI polish, …), kept in one folder that every agent can use (see below). |
| `claude/skills/summon/` | `~/.claude/skills/summon/` | `/summon`: Claude plans and reviews while other coding agents do the work in [herdr](https://herdr.dev) panes (see below). |
| `integrations/pi-review/` | `~/.pi/agent/integrations/claude-code/` | Optional MCP bridge for GPT reviews (see below). |

### Plugins

Installed automatically when the `claude` CLI is on your PATH:

| Plugin | Source |
| --- | --- |
| superpowers | [obra/superpowers-marketplace](https://github.com/obra/superpowers-marketplace) |
| ponytail | [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) |
| humanizer | [blader/humanizer](https://github.com/blader/humanizer) |
| academic-research-skills | [Imbad0202/academic-research-skills](https://github.com/Imbad0202/academic-research-skills) |

Not bundled, install separately if you want them:

- `microsoft-foundry` skill: `npx skills add microsoft/azure-skills`
- `sanity-best-practices` skill: published by Sanity
- [REA](https://github.com/morluto/rea) (reverse engineering of binaries, apps and web bundles): `npx rea-agents setup` registers its `rea` MCP server and installs its `reverse-engineer-anything` skill

### One skills folder for every agent

Shared skills are installed once into `~/.agents/skills`, which agy and opencode read natively. `~/.claude/skills/<name>` links to each one, and `~/.pi/agent/skills` links to the whole folder (if you don't already have one). Add or edit a skill in `~/.agents/skills` and every tool sees it. Skills that only make sense in Claude Code (like `/summon`) stay in `~/.claude/skills`.

## /summon: Claude as the brain, other agents as the hands

`/summon build <what> in <folder>` makes Claude plan the work, write a tight brief per task, and hand each task to the cheapest agent that can do it well, each in its own [herdr](https://herdr.dev) pane named after a summon (Ifrit, Shiva, Ramuh, Carbuncle, …). Claude waits on herdr's state events instead of watching, reviews every diff, re-runs the checks, and only then commits the task. Failed work is sent back once, then escalated (more effort, then a stronger model), then brought to you.

- **Tiers** in `roster.toml`: `free` (opencode's free models) → `light`/`normal`/`heavy`/`max` (agy, Gemini Flash → Neon). You can pin any task: `/summon … Ifrit on heavy, rest is your call`.
- **Safety:** agents run unattended, so briefs forbid git/deploy/credentials and limit each agent to its files; `bin/scope.sh` commits or rolls back only a task's own paths, and `/summon` stops if your project has uncommitted changes or is on `main`/`master`.
- **Needs:** herdr, Python 3.11+, git (Git Bash on Windows), and the harness CLIs you list in `roster.toml`. Check a harness with `bash bin/smoke.sh <kind> [--env K=V] -- <args>`.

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
bash claude/skills/summon/tests/scope_test.sh
# bridge (after installing it; one test reads the installed config.json)
cd ~/.pi/agent/integrations/claude-code && pnpm install && pnpm test
```

## Uninstall

Restore the `*.bak-<timestamp>` files the installer created, delete the skill folders you don't want from `~/.agents/skills/` along with their links in `~/.claude/skills/` (and the `~/.pi/agent/skills` link if the installer created it), and run `claude mcp remove pi-review --scope user` if you installed the bridge.

## Licenses

Bundled third-party skills keep their own licenses (for example, `vibe-security` is MIT by Chris Raroque, as noted in its `SKILL.md`, and [`unslop`](https://github.com/heydamir/unslop) is CC BY 4.0 by Damir Sokolovsky, with its `LICENSE` included). Plugins are installed from their upstream repos.
