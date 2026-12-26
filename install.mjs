#!/usr/bin/env node
// Installs this Claude Code setup for the current user.
// Usage: node install.mjs
// Existing files are backed up as <file>.bak-<timestamp>; existing skill folders are left alone.
// Shared skills go to ~/.agents/skills; ~/.claude/skills/<name> and ~/.pi/agent/skills link to it.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = path.dirname(fileURLToPath(import.meta.url));
const home = os.homedir();
const claudeDir = path.join(home, ".claude"); // CLAUDE.md imports ../.pi/agent/AGENTS.md relative to this
const piDir = path.join(home, ".pi", "agent");
const stamp = new Date().toISOString().replace(/[:.]/g, "-");

// Deep merge where `b` wins, nested objects merge, and arrays are unioned.
export function merge(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return [...new Set([...a, ...b])];
  const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
  if (isObj(a) && isObj(b)) {
    const out = { ...a };
    for (const key of Object.keys(b)) out[key] = merge(a[key], b[key]);
    return out;
  }
  return b === undefined ? a : b;
}

function backup(file) {
  if (!fs.existsSync(file)) return;
  fs.copyFileSync(file, `${file}.bak-${stamp}`);
  console.log(`  backed up ${file}`);
}

const lexists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
const same = (a, b) => fs.readFileSync(a, "utf8") === b;

// Leaves an up-to-date file alone so reruns don't pile up .bak files, and drops a symlink instead of
// writing through it into whatever it points at (like a hand-made link to the shared AGENTS.md).
export function writeIfChanged(to, text, log = console.log) {
  if (lexists(to) && fs.lstatSync(to).isSymbolicLink()) fs.rmSync(to);
  else if (fs.existsSync(to) && same(to, text)) return log(`  ${to} is up to date`);
  else backup(to);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, text);
  log(`  wrote ${to}`);
}

function installFile(from, to) {
  writeIfChanged(to, fs.readFileSync(path.join(repo, from), "utf8"));
}

// codex reads AGENTS.md as-is, so a link keeps it live. Windows without symlink rights gets a copy.
export function linkRules(target, to, log = console.log) {
  const real = (p) => { try { return fs.realpathSync(p); } catch { return null; } };
  if (lexists(to) && fs.lstatSync(to).isSymbolicLink()) {
    if (real(to) && real(to) === real(target)) return log(`  ${to} already links to ${target}`);
    fs.rmSync(to);
  } else if (fs.existsSync(to)) {
    if (!same(to, fs.readFileSync(target, "utf8"))) backup(to); // an identical earlier copy needs no backup
    fs.rmSync(to);
  }
  try {
    fs.symlinkSync(target, to, "file");
    log(`  linked ${to} -> ${target}`);
  } catch (e) {
    fs.copyFileSync(target, to);
    log(`  copied ${target} to ${to} (${e.code}; rerun after editing AGENTS.md)`);
  }
}

// Windows needs a shell to launch .cmd shims (npm-installed claude/pnpm); quoting there covers paths with spaces.
const win = process.platform === "win32";
function run(cmd, args, cwd, stdio = "inherit") {
  const quoted = win ? args.map((a) => (/\s/.test(a) ? `"${a}"` : a)) : args;
  return spawnSync(cmd, quoted, { cwd, stdio, shell: win }).status === 0;
}

function has(cmd) {
  return run(cmd, ["--version"], undefined, "ignore");
}

function installSettings() {
  const file = path.join(claudeDir, "settings.json");
  const ours = JSON.parse(fs.readFileSync(path.join(repo, "claude", "settings.json"), "utf8"));
  if (win) {
    // The status line needs PowerShell 7 and oh-my-posh; the script prints nothing if oh-my-posh is missing.
    const script = path.join(claudeDir, "claude-statusline.ps1").replace(/\\/g, "/");
    const command = `pwsh -NoProfile -ExecutionPolicy Bypass -File "${script}"`;
    ours.statusLine = { type: "command", command, padding: 0, refreshInterval: 2 };
  } else {
    // POSIX twin for Linux/macOS; prints nothing if oh-my-posh isn't installed.
    const script = path.join(claudeDir, "claude-statusline.sh");
    ours.statusLine = { type: "command", command: `sh "${script}"`, padding: 0, refreshInterval: 2 };
  }
  const current = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  writeIfChanged(file, JSON.stringify(merge(current, ours), null, 2) + "\n");
  console.log(`  merged ${file} (your hooks and other keys are kept)`);
  return ours;
}

// Directory links: junctions on Windows (no admin needed); the type is ignored elsewhere.
const link = (target, at) => fs.symlinkSync(target, at, "junction");

// Generic persona skills retired in the pstack-style overhaul; pruned from hub + Claude symlinks on install.
export const RETIRED_SKILLS = [
  "api-developer", "backend-architect", "frontend-architect", "system-architect",
  "expert-refactor", "performance-engineer",
  "data-analyst", "data-scientist-agent", "jupyter-notebook",
  "machine-learning-expert", "ml-engineer",
  "deep-research-agent", "literature-reviewer", "document-creator",
  "technical-writer", "requirements-analyst",
  "learning-guide", "microsoft-foundry", "senior-devops", "tech-stack-researcher",
];

// Shared skills live once in `hub` (~/.agents/skills, read natively by agy/opencode/codex); Claude and pi link to it.
// Claude-only skills (claudeSrc) are copied into Claude's folder. Removed repo skills are pruned safely without touching third-party skills.
export function installSkills(d, log = console.log) {
  fs.mkdirSync(d.hub, { recursive: true });
  fs.mkdirSync(d.claudeSkills, { recursive: true });

  const currentShared = fs.readdirSync(d.sharedSrc).filter((name) =>
    fs.statSync(path.join(d.sharedSrc, name)).isDirectory()
  );
  const currentSet = new Set(currentShared);
  const manifestPath = path.join(d.hub, ".herd-of-nerds-managed.json");
  let prevManaged = [];
  if (fs.existsSync(manifestPath)) {
    try { prevManaged = JSON.parse(fs.readFileSync(manifestPath, "utf8")).skills ?? []; } catch { prevManaged = []; }
  }

  // Prune anything previously managed by this repo (or explicitly retired) that is no longer in sharedSrc.
  const toPrune = new Set([
    ...prevManaged.filter((name) => !currentSet.has(name)),
    ...(d.prune ?? []).filter((name) => !currentSet.has(name)),
  ]);
  for (const name of toPrune) {
    const inHub = path.join(d.hub, name);
    if (lexists(inHub)) {
      fs.rmSync(inHub, { recursive: true, force: true });
      log(`  pruned skill ${name} from ${d.hub}`);
    }
    const inClaude = path.join(d.claudeSkills, name);
    // Only remove symlinks/junctions in Claude's skills dir; never delete a user's own local skill folder.
    if (lexists(inClaude) && fs.lstatSync(inClaude).isSymbolicLink()) {
      fs.rmSync(inClaude, { recursive: true, force: true });
      log(`  unlinked Claude skill ${name}`);
    }
  }

  const newlyManaged = new Set(prevManaged.filter((name) => currentSet.has(name)));
  for (const name of currentShared) {
    const inHub = path.join(d.hub, name);
    if (lexists(inHub)) {
      if (newlyManaged.has(name)) {
        fs.rmSync(inHub, { recursive: true, force: true });
        fs.cpSync(path.join(d.sharedSrc, name), inHub, { recursive: true });
        log(`  updated skill ${name}`);
      } else {
        log(`  skipped skill ${name} (already in ${d.hub})`);
      }
    } else {
      fs.cpSync(path.join(d.sharedSrc, name), inHub, { recursive: true });
      newlyManaged.add(name);
      log(`  installed skill ${name}`);
    }
    const inClaude = path.join(d.claudeSkills, name);
    // Claude already gets these from a plugin (e.g. /humanizer:humanizer); a second copy would show up twice.
    if (lexists(inClaude) || d.claudeViaPlugin?.includes(name)) continue;
    link(inHub, inClaude);
  }
  fs.writeFileSync(manifestPath, JSON.stringify({ skills: [...newlyManaged].sort() }, null, 2) + "\n");

  for (const name of fs.existsSync(d.claudeSrc) ? fs.readdirSync(d.claudeSrc) : []) {
    const target = path.join(d.claudeSkills, name);
    if (lexists(target)) { log(`  skipped Claude skill ${name} (already exists)`); continue; }
    fs.cpSync(path.join(d.claudeSrc, name), target, { recursive: true });
    log(`  installed Claude skill ${name}`);
  }
  if (!lexists(d.piSkills)) {
    fs.mkdirSync(path.dirname(d.piSkills), { recursive: true });
    link(d.hub, d.piSkills);
    log(`  linked ${d.piSkills} -> ${d.hub}`);
  } else if (!fs.lstatSync(d.piSkills).isSymbolicLink()) {
    log(`  left ${d.piSkills} as is; add "${d.hub}" to pi's skills setting to share skills with pi`);
  }
}

function installPlugins(settings) {
  if (!has("claude")) {
    console.log("  'claude' not on PATH; plugins will be offered from settings.json on next start.");
    return;
  }
  for (const { source } of Object.values(settings.extraKnownMarketplaces)) {
    run("claude", ["plugin", "marketplace", "add", source.repo]);
  }
  for (const id of Object.keys(settings.enabledPlugins)) run("claude", ["plugin", "install", id]);
}

function main() {
  console.log("Instructions:");
  installFile("claude/CLAUDE.md", path.join(claudeDir, "CLAUDE.md"));
  installFile("pi/AGENTS.md", path.join(piDir, "AGENTS.md"));
  installFile("claude/themes/retro-clean.json", path.join(claudeDir, "themes", "retro-clean.json"));
  installFile("claude/claude-teal.omp.json", path.join(claudeDir, "claude-teal.omp.json"));
  if (win) {
    installFile("claude/claude-statusline.ps1", path.join(claudeDir, "claude-statusline.ps1"));
  } else {
    const shDest = path.join(claudeDir, "claude-statusline.sh");
    installFile("claude/claude-statusline.sh", shDest);
    fs.chmodSync(shDest, 0o755);
  }
  console.log("Other agents:");
  const shared = fs.readFileSync(path.join(repo, "pi", "AGENTS.md"), "utf8").trimEnd();
  const rules = (dir) => path.join(repo, dir, "adaptations.md");
  const agents = [
    [path.join(home, ".codex"), (dir) => linkRules(path.join(piDir, "AGENTS.md"), path.join(dir, "AGENTS.md"))],
    [path.join(home, ".gemini", "config"), (dir) => writeIfChanged(path.join(dir, "GEMINI.md"), `${shared}\n\n${fs.readFileSync(rules("agy"), "utf8")}`)],
    [path.join(home, ".config", "opencode"), (dir) => writeIfChanged(path.join(dir, "AGENTS.md"), `${shared}\n\n${fs.readFileSync(rules("opencode"), "utf8")}`)],
  ];
  for (const [dir, install] of agents) {
    if (fs.existsSync(dir)) install(dir);
    else console.log(`  skipped ${dir} (not installed)`);
  }
  console.log("Settings:");
  const settings = installSettings();
  console.log("Skills:");
  installSkills({
    sharedSrc: path.join(repo, "skills"),
    claudeSrc: path.join(repo, "claude", "skills"),
    hub: path.join(home, ".agents", "skills"),
    claudeSkills: path.join(claudeDir, "skills"),
    piSkills: path.join(piDir, "skills"),
    claudeViaPlugin: ["humanizer"],
    prune: RETIRED_SKILLS,
  });
  console.log("Plugins:");
  installPlugins(settings);
  console.log("\nDone. Restart Claude Code, then check /plugin, /skills and /mcp.");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) main();
