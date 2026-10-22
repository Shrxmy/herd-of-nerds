// Test-only entrypoint supplies a mock Pi CLI without modifying config.json.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { startServer } from "../../src/server.js";

const config = {
  piCli: fileURLToPath(new URL("./mock-pi.js", import.meta.url)),
  provider: "openai-codex",
  model: "gpt-6.1-sol",
  thinking: "high",
};

if (process.env.PI_BRIDGE_TEST_EXIT_MARKER) {
  let signalled = false;
  process.once("SIGTERM", () => {
    signalled = true;
  });
  process.once("SIGINT", () => {
    signalled = true;
  });
  process.once("exit", (code) => {
    writeFileSync(
      process.env.PI_BRIDGE_TEST_EXIT_MARKER,
      JSON.stringify({ code, eof: process.stdin.readableEnded, signalled }),
    );
  });
}
await startServer({ config });
