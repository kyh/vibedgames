import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

const toolResult = z.object({
  result: z.object({
    content: z.array(z.object({ text: z.string() })),
    isError: z.boolean().optional(),
    structuredContent: z.record(z.string(), z.unknown()).optional(),
  }),
});

const toolList = z.object({
  result: z.object({
    tools: z.array(
      z.object({
        name: z.string(),
        outputSchema: z.object({ properties: z.record(z.string(), z.unknown()) }).optional(),
      }),
    ),
  }),
});

const errorBody = z.object({
  code: z.string(),
  data: z.object({ guidance: z.string() }).loose().optional(),
  message: z.string(),
});

type ToolArguments = Record<string, boolean | number | string>;

interface RequestParams {
  arguments?: ToolArguments;
  name?: string;
}

const messageOf = (text: string) =>
  text.startsWith("{")
    ? text
    : text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice("data:".length))
        .join("");

interface Registrar {
  register: (server: McpServer) => Promise<object>;
}

/** An MCP endpoint serving `registrar`'s tools, and calls to it as a client makes them. */
export const mcpClient = (registrar: Registrar) => {
  const handler = createMcpHandler(async () => {
    const server = new McpServer({ name: "test", version: "1.0.0" });
    await registrar.register(server);

    return server;
  });

  const send = async <T>(answer: z.ZodType<T>, method: string, params: RequestParams) => {
    const response = await handler.fetch(
      new Request("https://vibedgames.test/mcp", {
        body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
        headers: {
          accept: "application/json, text/event-stream",
          "content-type": "application/json",
          "mcp-protocol-version": "2025-06-18",
        },
        method: "POST",
      }),
    );

    return answer.parse(JSON.parse(messageOf(await response.text())));
  };

  const callTool = async (name: string, args: ToolArguments) => {
    const { result } = await send(toolResult, "tools/call", { arguments: args, name });
    const text = result.content[0]?.text ?? "";

    return {
      error: result.isError === true ? errorBody.parse(JSON.parse(text)) : undefined,
      isError: result.isError === true,
      structured: result.structuredContent,
      text,
    };
  };

  const listTools = async () => {
    const { result } = await send(toolList, "tools/list", {});

    return result.tools;
  };

  return { callTool, listTools };
};
