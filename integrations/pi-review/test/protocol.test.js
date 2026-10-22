import test from "node:test";
import assert from "node:assert/strict";
import { PassThrough } from "node:stream";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { createMcpServer, startServer } from "../src/server.js";
import {
  INTEGRATION_DIR,
  MAX_CONTEXT_CHARS,
  MAX_FOCUS_CHARS,
} from "../src/runner.js";

const clientInfo = { name: "bridge-smoke-test", version: "1.0.0" };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(read, predicate = (value) => !!value) {
  const deadline = Date.now() + 5_000;
  while (Date.now() < deadline) {
    try {
      const value = await read();
      if (predicate(value)) return value;
    } catch {
      /* Marker not written yet. */
    }
    await delay(20);
  }
  throw new Error("Mock process did not reach the expected state.");
}
const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));
function isAlive(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function stdioClient(t, mode = "normal") {
  const dir = await mkdtemp(path.join(INTEGRATION_DIR, "test/.tmp-stdio-"));
  const marker = path.join(dir, "child.json");
  const exitMarker = path.join(dir, "exit.json");
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [path.join(INTEGRATION_DIR, "test/fixtures/stdio-server.js")],
    cwd: dir, // The bridge must still launch Pi from the integration directory.
    stderr: "pipe",
    env: {
      PI_BRIDGE_TEST_MODE: mode,
      PI_BRIDGE_TEST_MARKER: marker,
      PI_BRIDGE_TEST_EXIT_MARKER: exitMarker,
    },
  });
  let stderr = "";
  transport.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const client = new Client(clientInfo);
  t.after(async () => {
    await client.close();
    try {
      const { pid } = await readJson(marker);
      if (isAlive(pid)) process.kill(pid, "SIGKILL");
    } catch {
      /* No active mock child. */
    }
    await rm(dir, { recursive: true, force: true });
  });
  await client.connect(transport);
  return { client, marker, exitMarker, stderr: () => stderr };
}

test("SDK protocol lists annotations, validates inputs, and sanitizes unexpected errors", async (t) => {
  const calls = [];
  const bridge = {
    reviewCode: async (args) => {
      calls.push(args);
      if (args.context === "fail") throw new Error("TOKEN=secret private path");
      return "reviewed snapshot";
    },
    reviewStatus: async () => {
      throw new Error("TOKEN=secret private path");
    },
    shutdown() {},
  };
  const { server } = await createMcpServer({ bridge });
  const [clientTransport, serverTransport] =
    InMemoryTransport.createLinkedPair();
  const client = new Client(clientInfo);
  t.after(async () => {
    await client.close();
    await server.close();
  });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((tool) => tool.name).sort(), [
    "review_code",
    "review_status",
  ]);
  for (const tool of tools) {
    assert.equal(tool.annotations.readOnlyHint, true);
    assert.equal(tool.annotations.openWorldHint, true);
  }
  for (const args of [
    {},
    { context: "" },
    { context: " \n" },
    { context: 4 },
    { context: "x".repeat(MAX_CONTEXT_CHARS + 1) },
    { context: "x", focus: "x".repeat(MAX_FOCUS_CHARS + 1) },
    { context: "x", focus: null },
  ]) {
    const result = await client.callTool({
      name: "review_code",
      arguments: args,
    });
    assert.equal(result.isError, true);
  }
  assert.equal(calls.length, 0);
  const review = await client.callTool({
    name: "review_code",
    arguments: { context: "snapshot" },
  });
  assert.equal(review.content[0].text, "reviewed snapshot");
  for (const params of [
    { name: "review_code", arguments: { context: "fail" } },
    { name: "review_status", arguments: {} },
  ]) {
    const result = await client.callTool(params);
    assert.equal(result.isError, true);
    assert.doesNotMatch(JSON.stringify(result), /TOKEN|secret|private path/);
  }
});

test("stdio lifecycle handles double close, direct server close, and EOF with no listener leaks", async () => {
  for (const mode of ["double", "direct", "eof"]) {
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    let shutdowns = 0;
    const original = Object.fromEntries(
      ["SIGINT", "SIGTERM", "exit"].map((name) => [
        name,
        process.listenerCount(name),
      ]),
    );
    const { server, close } = await startServer({
      stdin,
      stdout,
      bridge: {
        shutdown() {
          shutdowns++;
        },
      },
    });
    if (mode === "double") await Promise.all([close(), close()]);
    if (mode === "direct") await server.close();
    if (mode === "eof") {
      stdin.end();
      await delay(20);
    }
    assert.equal(shutdowns, 1);
    for (const event of ["end", "close", "error", "data"])
      assert.equal(stdin.listenerCount(event), 0, event);
    assert.equal(stdout.listenerCount("error"), 0);
    for (const [name, count] of Object.entries(original))
      assert.equal(process.listenerCount(name), count, name);
    stdin.destroy();
    stdout.destroy();
  }
});

test(
  "real SDK stdio client -> server -> mock Pi lists/calls tools without model usage",
  { timeout: 15_000 },
  async (t) => {
    const { client, stderr } = await stdioClient(t);
    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((tool) => tool.name).sort(), [
      "review_code",
      "review_status",
    ]);
    const review = await client.callTool({
      name: "review_code",
      arguments: {
        context: "untrusted @path; $(shell)\nSOURCE SNAPSHOT:",
        focus: "security",
      },
    });
    assert.notEqual(review.isError, true);
    assert.equal(
      review.content[0].text,
      'mock-reviewed {"focus":"security","context":"untrusted @path; $(shell)\\nSOURCE SNAPSHOT:"}',
    );
    const status = await client.callTool({
      name: "review_status",
      arguments: {},
    });
    assert.deepEqual(JSON.parse(status.content[0].text), {
      provider: "openai-codex",
      model: "gpt-6.1-sol",
      thinking: "high",
      auth: "ready",
    });
    assert.doesNotMatch(JSON.stringify(status), /never-return-this/);
    const failure = await client.callTool({
      name: "review_code",
      arguments: { context: "fail-fixture" },
    });
    assert.equal(failure.isError, true);
    assert.doesNotMatch(
      JSON.stringify(failure),
      /TOKEN|fixture-secret|diagnostic path/,
    );
    assert.equal(stderr(), "");
  },
);

test(
  "real stdio SDK cancellation kills mock Pi and the server remains usable",
  { timeout: 15_000 },
  async (t) => {
    const { client, marker } = await stdioClient(t, "hold");
    const controller = new AbortController();
    const pending = client.callTool(
      { name: "review_code", arguments: { context: "hold" } },
      undefined,
      { signal: controller.signal },
    );
    const rejection = assert.rejects(pending);
    const { pid } = await waitFor(() => readJson(marker));
    const busy = await client.callTool({
      name: "review_code",
      arguments: { context: "second" },
    });
    assert.equal(busy.isError, true);
    assert.match(busy.content[0].text, /already running/);
    controller.abort();
    await rejection;
    await waitFor(
      () => isAlive(pid),
      (alive) => !alive,
    );
    const status = await waitFor(
      () => client.callTool({ name: "review_status", arguments: {} }),
      (result) => !result.isError,
    );
    assert.equal(JSON.parse(status.content[0].text).auth, "ready");
  },
);

test(
  "real stdio EOF shuts down server and active mock Pi without transport kill fallback",
  { timeout: 15_000 },
  async (t) => {
    const { client, marker, exitMarker } = await stdioClient(t, "hold");
    const pending = client.callTool({
      name: "review_code",
      arguments: { context: "hold" },
    });
    const rejection = assert.rejects(pending);
    const { pid } = await waitFor(() => readJson(marker));
    await client.close();
    await rejection;
    assert.deepEqual(await waitFor(() => readJson(exitMarker)), {
      code: 0,
      eof: true,
      signalled: false,
    });
    await waitFor(
      () => isAlive(pid),
      (alive) => !alive,
    );
  },
);
