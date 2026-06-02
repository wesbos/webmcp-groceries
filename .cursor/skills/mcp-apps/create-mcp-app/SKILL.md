---
name: create-mcp-app
description: This skill should be used when the user asks to "create an MCP App", "add a UI to an MCP tool", "build an interactive MCP View", "scaffold an MCP App", or needs guidance on MCP Apps SDK patterns, UI-resource registration, MCP App lifecycle, or host integration. Provides comprehensive guidance for building MCP Apps with interactive UIs.
---

# Create MCP App

Build interactive UIs that run inside MCP-enabled hosts. An MCP App combines an MCP tool with an HTML resource that displays rich, interactive content.

## Core Concept: Tool + Resource

Every MCP App requires two linked parts:

1. Tool: called by the LLM or host and returns data.
2. Resource: serves bundled HTML UI that displays the data.

The tool's `_meta.ui.resourceUri` references the resource URI.

```text
Host calls tool -> Host renders resource UI -> Server returns result -> UI receives result
```

## Getting Reference Code

```bash
git clone --branch "v$(npm view @modelcontextprotocol/ext-apps version)" --depth 1 https://github.com/modelcontextprotocol/ext-apps.git /tmp/mcp-ext-apps
```

Framework templates live in `/tmp/mcp-ext-apps/examples/basic-server-{framework}/`.

| Template | Key Files |
|----------|-----------|
| `basic-server-vanillajs/` | `server.ts`, `src/mcp-app.ts`, `mcp-app.html` |
| `basic-server-react/` | `server.ts`, `src/mcp-app.tsx` |
| `basic-server-vue/` | `server.ts`, `src/App.vue` |
| `basic-server-svelte/` | `server.ts`, `src/App.svelte` |
| `basic-server-preact/` | `server.ts`, `src/mcp-app.tsx` |
| `basic-server-solid/` | `server.ts`, `src/mcp-app.tsx` |

## Critical Implementation Notes

### Dependencies

Use the project package manager to add dependencies rather than manually writing versions.

```bash
npm install @modelcontextprotocol/ext-apps @modelcontextprotocol/sdk zod
npm install -D typescript vite vite-plugin-singlefile tsx
```

### Server Registration

```typescript
import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

export function createServer() {
  const server = new McpServer({ name: "My MCP App", version: "1.0.0" });
  const resourceUri = "ui://my-app/mcp-app.html";

  registerAppTool(
    server,
    "show-app",
    {
      title: "Show App",
      description: "Displays the app UI.",
      inputSchema: {},
      _meta: { ui: { resourceUri } },
    },
    async () => ({
      content: [{ type: "text", text: "Showing app." }],
      structuredContent: {},
    })
  );

  registerAppResource(
    server,
    "My App UI",
    resourceUri,
    { mimeType: RESOURCE_MIME_TYPE },
    async () => ({
      contents: [
        {
          uri: resourceUri,
          mimeType: RESOURCE_MIME_TYPE,
          text: await readBundledHtml(),
        },
      ],
    })
  );

  return server;
}
```

### App Lifecycle

Register every handler before `connect()`.

```typescript
import { App, PostMessageTransport } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "My App", version: "1.0.0" });

app.ontoolinput = (params) => {
  renderInput(params.arguments);
};

app.ontoolresult = (result) => {
  renderResult(result.structuredContent);
};

app.onhostcontextchanged = (ctx) => {
  applyHostContext(ctx);
};

await app.connect(new PostMessageTransport());
```

## Vite Single File Build

```typescript
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    outDir: "dist",
    rollupOptions: {
      input: "mcp-app.html",
    },
  },
});
```

## Common Mistakes

- No text fallback in `content`.
- Missing CSP configuration for external origins.
- CSP config in the wrong `_meta` object.
- Registering handlers after `app.connect()`.
- Serving non-inlined assets in a sandboxed iframe.
