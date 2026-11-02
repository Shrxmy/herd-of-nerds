#!/usr/bin/env node
// Installs this Claude Code setup for the current user.
// Usage: node install.mjs [--with-gpt-review] [--pi-cli <path to pi cli.js>]
// Existing files are backed up as <file>.bak-<timestamp>; existing skill folders are left alone.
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

function installSkills() {
  const dest = path.join(claudeDir, "skills");
  fs.mkdirSync(dest, { recursive: true });
  for (const name of fs.readdirSync(path.join(repo, "skills"))) {
    const target = path.join(dest, name);
    if (fs.existsSync(target)) {
      console.log(`  skipped skill ${name} (already exists)`);
      continue;
    }
    fs.cpSync(path.join(repo, "skills", name), target, { recursive: true });
    console.log(`  installed skill ${name}`);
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

function findPiCli() {
  const rel = path.join("@earendil-works", "pi-coding-agent", "dist", "bundle", "cli.js");
  const roots = [];
  for (const pm of ["npm", "pnpm"]) {
    const r = spawnSync(pm, ["root", "-g"], { encoding: "utf8", shell: win });
    if (r.status !== 0) continue;
    const root = r.stdout.trim();
    roots.push(root);
    // pnpm v10+ nests global packages under <root>/<hash>/node_modules
    for (const sub of fs.existsSync(root) ? fs.readdirSync(root) : []) {
      roots.push(path.join(root, sub, "node_modules"));
    }
  }
  return roots.map((r) => path.join(r, rel)).find((p) => fs.existsSync(p));
}

function installGptReview() {
  const source = path.join(repo, "integrations", "pi-review");
  const dest = path.join(piDir, "integrations", "claude-code");
  for (const rel of fs.readdirSync(source, { recursive: true })) {
    if (fs.statSync(path.join(source, rel)).isFile()) backup(path.join(dest, rel));
  }
  fs.cpSync(source, dest, { recursive: true });
  console.log(`  copied bridge to ${dest}`);

  const config = path.join(dest, "config.json");
  const flag = process.argv.indexOf("--pi-cli");
  if (flag !== -1 || !fs.existsSync(config)) {
    const piCli = flag !== -1 ? path.resolve(process.argv[flag + 1] ?? "") : findPiCli();
    if (!piCli || !fs.existsSync(piCli)) {
      console.log("  Pi CLI not found. Install Pi, then re-run with --pi-cli <path to cli.js>.");
      return;
    }
    const value = { piCli: piCli.replace(/\\/g, "/"), provider: "openai-codex", model: "gpt-6.1-sol", thinking: "high" };
    backup(config);
    fs.writeFileSync(config, JSON.stringify(value, null, 2) + "\n");
    console.log(`  wrote ${config}`);
  }

  const installed = has("pnpm") ? run("pnpm", ["install", "--prod"], dest) : run("npm", ["install", "--omit=dev"], dest);
  if (!installed) {
    console.log("  dependency install failed; fix it and re-run.");
    return;
  }
  const server = path.join(dest, "src", "server.js").replace(/\\/g, "/");
  if (has("claude") && run("claude", ["mcp", "get", "pi-review"], undefined, "ignore")) {
    console.log("  pi-review MCP server already registered");
  } else if (!has("claude") || !run("claude", ["mcp", "add", "--scope", "user", "pi-review", "--", "node", server])) {
    console.log(`  register it yourself: claude mcp add --scope user pi-review -- node "${server}"`);
  }
}

function main() {
  console.log("Instructions and agents:");
  installFile("claude/CLAUDE.md", path.join(claudeDir, "CLAUDE.md"));
  installFile("claude/agents/gpt-reviewer.md", path.join(claudeDir, "agents", "gpt-reviewer.md"));
  installFile("pi/AGENTS.md", path.join(piDir, "AGENTS.md"));
  installFile("claude/themes/retro-clean.json", path.join(claudeDir, "themes", "retro-clean.json"));
  if (win) {
    installFile("claude/claude-statusline.ps1", path.join(claudeDir, "claude-statusline.ps1"));
    installFile("claude/claude-teal.omp.json", path.join(claudeDir, "claude-teal.omp.json"));
  }
  console.log("Settings:");
  const settings = installSettings();
  console.log("Skills:");
  installSkills();
  console.log("Plugins:");
  installPlugins(settings);
  if (process.argv.includes("--with-gpt-review")) {
    console.log("GPT review bridge:");
    installGptReview();
  }
  console.log("\nDone. Restart Claude Code, then check /plugin, /skills and /mcp.");
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) main();
