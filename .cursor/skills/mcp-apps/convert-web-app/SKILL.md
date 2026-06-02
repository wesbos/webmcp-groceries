---
name: convert-web-app
description: This skill should be used when the user asks to "add MCP App support to my web app", "turn my web app into a hybrid MCP App", "make my web page work as an MCP App too", "wrap my existing UI as an MCP App", "convert iframe embed to MCP App", "turn my SPA into an MCP App", or needs to add MCP App support to an existing web application while keeping it working standalone. Provides guidance for analyzing existing web apps and creating a hybrid web + MCP App with server-side tool and resource registration.
---

# Add MCP App Support to a Web App

Add MCP App support to an existing web application so it works both as a standalone web app and as an MCP App that renders inline in MCP-enabled hosts.

## How It Works

The existing web app stays intact. A thin initialization layer detects whether the app is running inside an MCP host or as a regular web page, and fetches parameters from the appropriate source. A new MCP server wraps the app's bundled HTML as a resource and registers a tool to display it.

```text
Standalone: Browser loads page -> App reads URL params / APIs -> renders
MCP App: Host calls tool -> Server returns result -> Host renders iframe -> App reads MCP lifecycle -> renders
```

## Step 1: Analyze the Existing Web App

Investigate:

1. Data sources: URL params, API calls, props, hardcoded data, or storage.
2. External dependencies: CDN scripts, fonts, API endpoints, iframes, WebSockets.
3. Build system: bundler, framework, entry points.
4. User interactions: inputs/forms that map to tool parameters.
5. Runtime detection: origin, query params, or iframe checks.

## Step 2: Investigate CSP Requirements

MCP Apps HTML runs in a sandboxed iframe with no same-origin server. Every external origin must be declared in CSP.

Document:

- `resourceDomains`: origins serving images, fonts, styles, scripts.
- `connectDomains`: origins for API/fetch requests.
- `frameDomains`: origins for nested iframes.

If no origins are found, custom CSP domains may not be needed.

## Step 3: Set Up the MCP Server

```typescript
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import {
  registerAppTool,
  registerAppResource,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";

export function createServer() {
  const server = new McpServer({ name: "my-app", version: "1.0.0" });
  const resourceUri = "ui://my-app/mcp-app.html";

  registerAppTool(
    server,
    "show-app",
    {
      description: "Displays the app with the given parameters",
      inputSchema: { query: z.string().optional() },
      _meta: { ui: { resourceUri } },
    },
    async (args) => ({
      content: [{ type: "text", text: `Showing app for: ${args.query ?? ""}` }],
      structuredContent: { query: args.query ?? "" },
    })
  );

  registerAppResource(
    server,
    "My App UI",
    resourceUri,
    { mimeType: RESOURCE_MIME_TYPE },
    async () => {
      const html = await fs.readFile(
        path.resolve(import.meta.dirname, "dist", "mcp-app.html"),
        "utf-8"
      );
      return {
        contents: [{ uri: resourceUri, mimeType: RESOURCE_MIME_TYPE, text: html }],
      };
    }
  );

  return server;
}
```

## Step 4: Adapt the Build Pipeline

The MCP App build must produce a single HTML file using `vite-plugin-singlefile`. The standalone web app build stays unchanged.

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

## Step 5: Add MCP App Initialization Alongside Existing Logic

Instead of replacing app data sources, add an alternative MCP initialization path.

```typescript
import {
  App,
  PostMessageTransport,
  applyDocumentTheme,
  applyHostStyleVariables,
  applyHostFonts,
} from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "My App", version: "1.0.0" });

app.ontoolinput = (input) => {
  renderInput(input.arguments ?? {});
};

app.ontoolresult = (result) => {
  renderResult(result.structuredContent ?? {});
};

app.onhostcontextchanged = (ctx) => {
  if (ctx.theme) applyDocumentTheme(ctx.theme);
  if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
  if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
  if (ctx.safeAreaInsets) {
    const { top, right, bottom, left } = ctx.safeAreaInsets;
    document.body.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
  }
};

await app.connect(new PostMessageTransport());
```

## Common Mistakes

- Forgetting CSP declarations for external origins.
- Using `localStorage` or `sessionStorage` in MCP mode.
- Missing `vite-plugin-singlefile`.
- Registering handlers after `connect()`.
- Forgetting text fallback.
- Replacing standalone logic instead of branching.
