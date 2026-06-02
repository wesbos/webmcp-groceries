declare module "@modelcontextprotocol/ext-apps/server" {
  import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

  export const RESOURCE_MIME_TYPE: "text/html;profile=mcp-app";

  export function registerAppTool(
    server: Pick<McpServer, "registerTool">,
    name: string,
    config: Record<string, unknown>,
    callback: (args: never) => unknown | Promise<unknown>
  ): unknown;

  export function registerAppResource(
    server: Pick<McpServer, "registerResource">,
    name: string,
    uri: string,
    config: Record<string, unknown>,
    callback: () => unknown | Promise<unknown>
  ): unknown;
}
