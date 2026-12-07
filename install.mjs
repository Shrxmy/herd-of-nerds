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

function installFile(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  backup(to);
  fs.copyFileSync(path.join(repo, from), to);
  console.log(`  installed ${to}`);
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
  }
  const current = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  backup(file);
  fs.writeFileSync(file, JSON.stringify(merge(current, ours), null, 2) + "\n");
  console.log(`  merged ${file} (your hooks and other keys are kept)`);
  return ours;
}

const lexists = (p) => { try { fs.lstatSync(p); return true; } catch { return false; } };
// Directory links: junctions on Windows (no admin needed); the type is ignored elsewhere.
const link = (target, at) => fs.symlinkSync(target, at, "junction");

// Shared skills live once in `hub` (~/.agents/skills, read natively by agy/opencode/codex); Claude and pi link to it.
// Claude-only skills (claudeSrc) are copied into Claude's folder. Anything that already exists is left alone.
export function installSkills(d, log = console.log) {
  fs.mkdirSync(d.hub, { recursive: true });
  fs.mkdirSync(d.claudeSkills, { recursive: true });
  for (const name of fs.readdirSync(d.sharedSrc)) {
    const inHub = path.join(d.hub, name);
    if (lexists(inHub)) log(`  skipped skill ${name} (already in ${d.hub})`);
    else { fs.cpSync(path.join(d.sharedSrc, name), inHub, { recursive: true }); log(`  installed skill ${name}`); }
    const inClaude = path.join(d.claudeSkills, name);
    // Claude already gets these from a plugin (e.g. /humanizer:humanizer); a second copy would show up twice.
    if (lexists(inClaude) || d.claudeViaPlugin?.includes(name)) continue;
    link(inHub, inClaude);
  }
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
  if (win) {
    installFile("claude/claude-statusline.ps1", path.join(claudeDir, "claude-statusline.ps1"));
    installFile("claude/claude-teal.omp.json", path.join(claudeDir, "claude-teal.omp.json"));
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
  });
  console.log("Plugins:");
  installPlugins(settings);
  console.log("\nDone. Restart Claude Code, then check /plugin, /skills and /mcp.");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) main();
