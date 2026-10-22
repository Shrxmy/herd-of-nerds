import { test } from "node:test";
import assert from "node:assert/strict";
import { merge } from "../install.mjs";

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
