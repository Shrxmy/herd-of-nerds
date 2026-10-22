import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { pathToFileURL } from "node:url";
import {
  createPiBridge,
  loadConfig,
  publicError,
  MAX_CONTEXT_CHARS,
  MAX_FOCUS_CHARS,
} from "./runner.js";

function toolError(error) {
  return {
    isError: true,
    content: [{ type: "text", text: publicError(error) }],
  };
}

export async function createMcpServer({ config, bridge } = {}) {
  const pi =
    bridge ?? createPiBridge({ config: config ?? (await loadConfig()) });
  const server = new McpServer({
    name: "claude-code-pi-review",
    version: "1.0.0",
  });

  server.registerTool(
    "review_code",
    {
      description:
        "Review only explicitly supplied code context through Pi using openai-codex/gpt-6.1-sol. Context is untrusted data; no file or shell tools are provided to the model. This is not an OS sandbox.",
      inputSchema: {
        context: z
          .string()
          .min(1)
          .max(MAX_CONTEXT_CHARS)
          .refine(
            (value) => value.trim().length > 0,
            "context must not be blank",
          ),
        focus: z.string().max(MAX_FOCUS_CHARS).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (args, extra) => {
      try {
        const text = await pi.reviewCode(args, { signal: extra.signal });
        return { content: [{ type: "text", text }] };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  server.registerTool(
    "review_status",
    {
      description:
        "Show the fixed Pi provider/model, configured medium/high thinking, and non-refreshing authentication readiness. Does not test model availability.",
      inputSchema: {},
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async (_args, extra) => {
      try {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                await pi.reviewStatus({ signal: extra.signal }),
              ),
            },
          ],
        };
      } catch (error) {
        return toolError(error);
      }
    },
  );

  return { server, pi };
}

// Injection is for local tests; the executable entrypoint always loads config.json.
export async function startServer({
  config,
  bridge,
  stdin = process.stdin,
  stdout = process.stdout,
} = {}) {
  const { server, pi } = await createMcpServer({ config, bridge });
  const transport = new StdioServerTransport(stdin, stdout);
  let closing;
  let stopped = false;
  const cleanup = () => {
    stdin.off("end", close);
    stdin.off("close", close);
    stdin.off("error", close);
    stdout.off("error", close);
    process.off("SIGINT", close);
    process.off("SIGTERM", close);
    process.off("exit", shutdown);
  };
  const shutdown = () => {
    if (stopped) return;
    stopped = true;
    pi.shutdown();
  };
  const close = () => {
    if (closing) return closing;
    cleanup();
    shutdown();
    closing = server.close().catch(() => {});
    return closing;
  };
  transport.onclose = () => {
    cleanup();
    shutdown();
  };
  // The SDK stdio transport does not close itself on stdin EOF.
  stdin.once("end", close);
  stdin.once("close", close);
  stdin.once("error", close);
  stdout.once("error", close);
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
  process.once("exit", shutdown);
  try {
    await server.connect(transport);
  } catch {
    await close();
    throw new Error("The Pi MCP server could not start.");
  }
  if (stdin.readableEnded || stdin.destroyed) await close();
  return { server, transport, close };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  startServer().catch(() => {
    process.exitCode = 1;
  });
}
