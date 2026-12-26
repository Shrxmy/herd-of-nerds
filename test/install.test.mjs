import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { merge, writeIfChanged, linkRules } from "../install.mjs";

test("merge keeps existing keys, unions arrays, and lets the repo win on conflicts", () => {
  const current = { hooks: { Stop: [] }, model: "sonnet", permissions: { allow: ["Bash(ls)"], deny: ["x"] } };
  const ours = { model: "opus", permissions: { allow: ["mcp__a", "Bash(ls)"] }, enabledPlugins: { p: true } };
  assert.deepEqual(merge(current, ours), {
    hooks: { Stop: [] },
    model: "opus",
    permissions: { allow: ["Bash(ls)", "mcp__a"], deny: ["x"] },
    enabledPlugins: { p: true },
  });
});

const quiet = () => {};
const bakCount = (d) => fs.readdirSync(d).filter((f) => f.includes(".bak-")).length;
function tmp(t) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "hon-rules-"));
  t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  return d;
}
// Windows without Developer Mode can't make symlinks; the installer copies there, so skip the link tests.
const noSymlinks = (() => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "hon-probe-"));
  try { fs.symlinkSync(path.join(d, "missing"), path.join(d, "l"), "file"); return false; }
  catch { return "symlinks not permitted here"; }
  finally { fs.rmSync(d, { recursive: true, force: true }); }
})();

test("writeIfChanged leaves an identical file alone and backs up a different one", (t) => {
  const d = tmp(t), to = path.join(d, "GEMINI.md");
  fs.writeFileSync(to, "same");
  writeIfChanged(to, "same", quiet);
  assert.equal(bakCount(d), 0);
  writeIfChanged(to, "new", quiet);
  assert.equal(bakCount(d), 1);
  assert.equal(fs.readFileSync(to, "utf8"), "new");
});

test("writeIfChanged replaces a symlink instead of writing through it into the shared file", { skip: noSymlinks }, (t) => {
  const d = tmp(t), shared = path.join(d, "AGENTS.md"), to = path.join(d, "GEMINI.md");
  fs.writeFileSync(shared, "shared");
  fs.symlinkSync(shared, to);
  writeIfChanged(to, "shared\n\nagy", quiet);
  assert.equal(fs.readFileSync(shared, "utf8"), "shared");
  assert.equal(fs.lstatSync(to).isSymbolicLink(), false);
  assert.equal(fs.readFileSync(to, "utf8"), "shared\n\nagy");
});

test("linkRules backs up a different file, links, and is a no-op when already linked", { skip: noSymlinks }, (t) => {
  const d = tmp(t), shared = path.join(d, "shared.md"), to = path.join(d, "AGENTS.md");
  fs.writeFileSync(shared, "shared");
  fs.writeFileSync(to, "old");
  linkRules(shared, to, quiet);
  assert.equal(fs.realpathSync(to), fs.realpathSync(shared));
  assert.equal(bakCount(d), 1);
  const logs = [];
  linkRules(shared, to, (m) => logs.push(m));
  assert.match(logs[0], /already links/);
  assert.equal(bakCount(d), 1);
});
