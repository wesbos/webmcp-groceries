import { getRequestListener } from "@hono/node-server";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import * as http from "node:http";
import { app } from "./http.js";
import { createMcpServer } from "./mcp.js";

const port = Number.parseInt(process.env.PORT ?? "5577", 10);
const honoListener = getRequestListener(app.fetch);

function setMcpCorsHeaders(res: http.ServerResponse) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader(
    "Access-Control-Allow-Headers",
    "Content-Type, mcp-session-id, mcp-protocol-version, last-event-id"
  );
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Expose-Headers", "mcp-session-id");
}

async function handleMcpRequest(req: http.IncomingMessage, res: http.ServerResponse) {
  setMcpCorsHeaders(res);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  const mcpServer = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });

  res.on("close", () => {
    void transport.close();
    void mcpServer.close();
  });

  try {
    await mcpServer.connect(transport);
    await transport.handleRequest(req, res);
  } catch (error) {
    console.error("MCP request failed:", error);
    if (!res.headersSent) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          jsonrpc: "2.0",
          error: { code: -32603, message: "Internal server error" },
          id: null,
        })
      );
    }
  }
}

export async function startHttpServer() {
  const server = http.createServer((req, res) => {
    const pathname = new URL(req.url ?? "/", `http://${req.headers.host}`).pathname;
    if (pathname === "/mcp") {
      void handleMcpRequest(req, res);
      return;
    }

    void honoListener(req, res);
  });

  server.listen(port, () => {
    console.log(`Grocery app server listening on http://localhost:${port}`);
    console.log(`MCP endpoint listening on http://localhost:${port}/mcp`);
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };

  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

export async function startStdioServer() {
  const server = createMcpServer();
  await server.connect(new StdioServerTransport());
}

async function main() {
  if (process.argv.includes("--stdio")) {
    await startStdioServer();
  } else {
    await startHttpServer();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exit(1);
});
