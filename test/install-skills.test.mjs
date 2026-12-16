// Run: node --test test/
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { installSkills } from "../install.mjs";

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "skills test "));
  const d = {
    sharedSrc: path.join(root, "repo", "skills"),
    claudeSrc: path.join(root, "repo", "claude", "skills"),
    hub: path.join(root, "home", ".agents", "skills"),
    claudeSkills: path.join(root, "home", ".claude", "skills"),
    piSkills: path.join(root, "home", ".pi", "agent", "skills"),
  };
  for (const [dir, name] of [[d.sharedSrc, "a"], [d.sharedSrc, "b"], [d.claudeSrc, "summon"]]) {
    fs.mkdirSync(path.join(dir, name), { recursive: true });
    fs.writeFileSync(path.join(dir, name, "SKILL.md"), `name: ${name}\n`);
  }
  fs.mkdirSync(path.dirname(d.piSkills), { recursive: true });
  return { root, d };
}
const real = (p) => fs.realpathSync(p);
const quiet = () => {};

test("shared skills go to the hub and Claude/pi link to it; Claude-only skills stay in Claude", () => {
  const { d } = setup();
  installSkills(d, quiet);
  assert.ok(fs.existsSync(path.join(d.hub, "a", "SKILL.md")));
  assert.equal(real(path.join(d.claudeSkills, "a")), real(path.join(d.hub, "a")));
  assert.equal(real(d.piSkills), real(d.hub));
  assert.ok(fs.existsSync(path.join(d.claudeSkills, "summon", "SKILL.md")));
  assert.ok(!fs.existsSync(path.join(d.hub, "summon")));
});

test("skills Claude gets from a plugin go to the hub but are not linked into Claude", () => {
  const { d } = setup();
  installSkills({ ...d, claudeViaPlugin: ["b"] }, quiet);
  assert.ok(fs.existsSync(path.join(d.hub, "b", "SKILL.md")));
  assert.ok(!fs.existsSync(path.join(d.claudeSkills, "b")));
  assert.equal(real(path.join(d.claudeSkills, "a")), real(path.join(d.hub, "a")));
});

test("existing folders are left alone and re-running is safe", () => {
  const { d } = setup();
  fs.mkdirSync(path.join(d.claudeSkills, "b"), { recursive: true });
  fs.writeFileSync(path.join(d.claudeSkills, "b", "SKILL.md"), "mine\n");
  fs.mkdirSync(d.piSkills);
  fs.writeFileSync(path.join(d.piSkills, "keep.txt"), "mine\n");
  installSkills(d, quiet);
  installSkills(d, quiet);
  assert.equal(fs.readFileSync(path.join(d.claudeSkills, "b", "SKILL.md"), "utf8"), "mine\n");
  assert.ok(!fs.lstatSync(d.piSkills).isSymbolicLink());
  assert.ok(fs.existsSync(path.join(d.piSkills, "keep.txt")));
  assert.equal(real(path.join(d.claudeSkills, "a")), real(path.join(d.hub, "a")));
});

test("removed managed skills are pruned from hub and Claude symlinks without touching third-party skills", () => {
  const { d } = setup();
  // Third-party skill in hub that herd-of-nerds does not own.
  fs.mkdirSync(path.join(d.hub, "third-party"), { recursive: true });
  fs.writeFileSync(path.join(d.hub, "third-party", "SKILL.md"), "ext\n");

  installSkills(d, quiet);
  assert.ok(fs.existsSync(path.join(d.hub, "b", "SKILL.md")));
  assert.ok(fs.lstatSync(path.join(d.claudeSkills, "b")).isSymbolicLink());

  // Remove "b" from repo and re-install: "b" should be pruned, "third-party" untouched.
  fs.rmSync(path.join(d.sharedSrc, "b"), { recursive: true, force: true });
  installSkills(d, quiet);
  assert.ok(!fs.existsSync(path.join(d.hub, "b")));
  assert.ok(!fs.existsSync(path.join(d.claudeSkills, "b")));
  assert.ok(fs.existsSync(path.join(d.hub, "third-party", "SKILL.md")));
  assert.ok(fs.existsSync(path.join(d.hub, "a", "SKILL.md")));
});
