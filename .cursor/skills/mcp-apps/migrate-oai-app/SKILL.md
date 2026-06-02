---
name: migrate-oai-app
description: This skill should be used when the user asks to "migrate from OpenAI Apps SDK", "convert OpenAI App to MCP", "port from window.openai", "migrate from skybridge", "convert openai/outputTemplate", or needs guidance on converting OpenAI Apps SDK applications to MCP Apps SDK. Provides step-by-step migration guidance with API mapping tables.
---

# Migrate OpenAI App to MCP

Migrate existing OpenAI Apps SDK applications to the MCP Apps SDK (`@modelcontextprotocol/ext-apps`). MCP Apps provides an open protocol for interactive UIs in conversational clients.

## Best Practices

- Use the project package manager to add dependencies instead of manually writing versions.
- Register MCP App lifecycle handlers before calling `connect()`.
- Keep text fallbacks in all tool results.
- Investigate CSP before finishing.

## Getting Reference Code

```bash
git clone --branch "v$(npm view @modelcontextprotocol/ext-apps version)" --depth 1 https://github.com/modelcontextprotocol/ext-apps.git /tmp/mcp-ext-apps
```

Read `/tmp/mcp-ext-apps/docs/migrate_from_openai_apps.md` for full mapping tables.

## CSP Investigation

MCP Apps HTML is served as an MCP resource, not as a web page, and runs in a sandboxed iframe with no same-origin server. Every origin must be declared in CSP, including localhost or production API origins.

Document:

- `resourceDomains`: origins serving images, fonts, styles, scripts.
- `connectDomains`: origins for API/fetch requests.
- `frameDomains`: origins for nested iframes.

## Key Conceptual Changes

### Server-Side

Use `registerAppTool()` and `registerAppResource()` helpers instead of OpenAI-specific metadata.

```typescript
registerAppTool(
  server,
  "my-tool",
  {
    description: "Shows data with an MCP App UI",
    inputSchema: {},
    _meta: { ui: { resourceUri: "ui://my-app/mcp-app.html" } },
  },
  async () => ({
    content: [{ type: "text", text: "Text fallback" }],
    structuredContent: { ok: true },
  })
);
```

### Client-Side

OpenAI Apps use a synchronous `window.openai` global. MCP Apps use an async `App` instance with handlers.

```typescript
import { App, PostMessageTransport } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "My App", version: "1.0.0" });

app.ontoolinput = (params) => {
  renderInput(params.arguments);
};

app.ontoolresult = (result) => {
  renderOutput(result.structuredContent);
};

await app.connect(new PostMessageTransport());
```

## Before Finishing

Search for old OpenAI patterns and replace them:

- `"openai/` metadata keys.
- `text/html+skybridge`.
- `window.openai.toolInput`.
- `window.openai.toolOutput`.
- `window.openai`.

For each CSP origin discovered, ensure it appears in the `registerAppResource()` response metadata.

## Testing

Use an MCP Apps-capable host or the `examples/basic-host` from the `ext-apps` repo. Verify:

1. App loads without console errors.
2. `ontoolinput` fires with arguments.
3. `ontoolresult` fires with structured data.
4. Host styling applies correctly.
