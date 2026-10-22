// Local mock only: never imports Pi, authenticates, or uses the network.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const args = process.argv.slice(2);
const integrationDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
try {
  assert.equal(process.cwd(), integrationDir);
  if (args[0] === "auth") {
    assert.deepEqual(args, [
      "auth",
      "check",
      "--provider",
      "openai-codex",
      "--no-refresh",
      "--json",
    ]);
    process.stdout.write(
      JSON.stringify({ status: "ready", diagnostic: "never-return-this" }),
    );
  } else {
    assert.deepEqual(args.slice(0, 17), [
      "--print",
      "--no-session",
      "--no-tools",
      "--no-mcp",
      "--no-extensions",
      "--no-skills",
      "--no-prompt-templates",
      "--no-themes",
      "--no-context-files",
      "--no-approve",
      "--offline",
      "--provider",
      "openai-codex",
      "--model",
      "gpt-6.1-sol",
      "--thinking",
      "high",
    ]);
    assert.equal(args.length, 19);
    assert.equal(args[17], "--system-prompt");
    assert.match(args[18], /untrusted user data/);
    let input = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => {
      input += chunk;
    });
    process.stdin.on("end", () => {
      const snapshot = JSON.parse(input.slice(input.indexOf("{")));
      if (process.env.PI_BRIDGE_TEST_MODE === "hold") {
        writeFileSync(
          process.env.PI_BRIDGE_TEST_MARKER,
          JSON.stringify({ pid: process.pid }),
        );
        setInterval(() => {}, 1_000);
      } else if (snapshot.context === "fail-fixture") {
        process.stderr.write("TOKEN=fixture-secret diagnostic path");
        process.exitCode = 1;
      } else {
        process.stdout.write(`mock-reviewed ${JSON.stringify(snapshot)}`);
      }
    });
  }
} catch {
  process.stderr.write("TOKEN=fixture-secret invalid mock invocation");
  process.exitCode = 1;
}
