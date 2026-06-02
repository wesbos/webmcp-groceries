# SQLite + WebMCP Grocery List

A demo grocery list app backed by SQLite. It keeps the original browser [WebMCP](https://developer.chrome.com/docs/ai/webmcp) implementation for browser-based agents and also exposes the same grocery tools through an MCP server with an MCP Apps UI for chat clients.

> **Note:** WebMCP is an early-stage specification. This app loads [`@mcp-b/global`](https://www.npmjs.com/package/@mcp-b/global) so tools register with the **WebMCP-B Chrome extension** (MCP bridge transport). For native Chrome 146+ declarative form tools, also enable `chrome://flags/#enable-webmcp-testing`.

![Screenshot](screenshot.png)

## Setup

```bash
pnpm install
pnpm dev
```

`pnpm dev` starts the Hono backend on `http://localhost:3001` and the Vite app on `http://localhost:5173`. The browser app calls `/api/*`, which Vite proxies to Hono.

SQLite data is stored in `data/groceries.sqlite` by default. Set `GROCERIES_DB_PATH=/path/to/file.sqlite` to use a different database file. The demo seed data is inserted only when the database is empty.

## Scripts

```bash
pnpm dev          # Hono/MCP server + Vite dev server
pnpm build        # typecheck + web build + MCP App single-file build
pnpm serve        # serve the built app and /mcp endpoint from Hono
pnpm mcp:stdio    # run the MCP server over stdio
pnpm lint
```

## Browser WebMCP

`@mcp-b/global` auto-initializes in `src/main.tsx` before React mounts. After starting the dev server, open the page and connect with the [WebMCP-B extension](https://docs.mcp-b.ai/). Refresh the tab if tools do not appear immediately.

**Debugging:** `navigator.modelContextTesting?.listTools()` in the console only proves tools are registered on the page — the extension needs `@mcp-b/global` (not `@mcp-b/webmcp-polyfill` alone) to discover them via the bridge.

## WebMCP Tools

**Imperative** (JS API — read-only queries):

- `get_stores` — list all stores with IDs and item counts
- `get_all_items` — every item across all stores
- `get_items_by_store` — items for a specific store

**Declarative** (HTML form API — mutations):

- `add_item` — add a grocery item to a store
- `delete_item` — remove an item by ID
- `toggle_purchased` — mark/unmark purchased
- `move_item` — move an item between stores
- `add_store` — create a new store column
- `delete_store` — remove a store and its items

**Generative UI** (imperative — customize the live page):

- `get_page_dom` — structured DOM snapshot with store selectors and brand colors
- `query_dom` — inspect elements by CSS selector
- `update_dom` — small imperative DOM edits (style, class, attribute, HTML)
- `apply_generative_ui` — apply AI-generated `html`, `css`, and/or `js` bundles
- `clear_generative_ui` — remove injected generative styles/HTML

Example agent flow: call `get_page_dom`, then `apply_generative_ui` with CSS like `.store-column[data-store-name="Costco"] .item-list { background: #E31837; }` (brand colors are included in the snapshot).

## MCP Server And MCP App

The MCP server lives in `server/mcp.ts` and uses the same SQLite service as the REST API. It exposes:

- `show_grocery_app` — opens the interactive MCP Apps UI
- `get_stores`
- `get_all_items`
- `get_items_by_store`
- `add_item`
- `delete_item`
- `toggle_purchased`
- `move_item`
- `add_store`
- `delete_store`

HTTP endpoint:

```text
http://localhost:3001/mcp
```

Stdio client config example:

```json
{
  "mcpServers": {
    "groceries": {
      "command": "pnpm",
      "args": ["mcp:stdio"],
      "cwd": "/Users/wesbos/Videos/hot-tips/code/webcmcp/webmcp-groceries"
    }
  }
}
```

The MCP App iframe is built from `mcp-app.html` and `src/mcpApp.tsx` into `dist/mcp-app.html`.
