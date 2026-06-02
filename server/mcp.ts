import {
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { z } from "zod";
import {
  addItem,
  addStore,
  deleteItem,
  deleteStore,
  getAllItems,
  getItemsByStore,
  getStoreSummaries,
  getStores,
  moveItem,
  toggleItemPurchased,
} from "./groceries.js";

const resourceUri = "ui://groceries/mcp-app.html";
const appToolMeta = { ui: { resourceUri } };

function text(data: unknown) {
  return JSON.stringify(data, null, 2);
}

function success(message: string, structuredContent?: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: message }],
    structuredContent,
  };
}

function storesResult(message = "Grocery stores loaded.") {
  const stores = getStores();
  return success(message, { stores });
}

function findStoreByIdOrName(storeId?: string, storeName?: string) {
  const stores = getStores();
  if (storeId) return stores.find((store) => store.id === storeId);
  if (storeName) {
    const normalized = storeName.toLowerCase();
    return stores.find((store) => store.name.toLowerCase() === normalized);
  }
  return undefined;
}

export function createMcpServer() {
  const server = new McpServer({
    name: "webmcp-groceries",
    version: "1.0.0",
  });

  registerAppTool(
    server,
    "show_grocery_app",
    {
      title: "Show Grocery App",
      description:
        "Open the interactive grocery list app backed by the SQLite database.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
      _meta: appToolMeta,
    },
    async () => {
      const stores = getStores();
      return {
        content: [
          {
            type: "text" as const,
            text: `Showing ${stores.length} grocery store list(s).`,
          },
        ],
        structuredContent: { view: "board", stores },
      };
    }
  );

  registerAppTool(
    server,
    "show_store",
    {
      title: "Show Store",
      description:
        "Open an interactive view for one store and its grocery items. Provide either store_id or store_name.",
      inputSchema: {
        store_id: z.string().optional().describe("The store ID to show"),
        store_name: z.string().optional().describe("The store name to show"),
      },
      annotations: { readOnlyHint: true },
      _meta: appToolMeta,
    },
    async ({ store_id, store_name }) => {
      const store = findStoreByIdOrName(store_id, store_name);
      if (!store) {
        return {
          content: [
            {
              type: "text" as const,
              text: "Store not found. Use get_stores or show_store_picker to choose one.",
            },
          ],
          isError: true,
        };
      }

      return {
        content: [
          {
            type: "text" as const,
            text: `Showing ${store.name} with ${store.items.length} item(s).`,
          },
        ],
        structuredContent: {
          view: "store",
          storeId: store.id,
          stores: getStores(),
        },
      };
    }
  );

  registerAppTool(
    server,
    "show_store_picker",
    {
      title: "Show Store Picker",
      description:
        "Open a compact picker of grocery stores with item counts and buttons to inspect a store.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
      _meta: appToolMeta,
    },
    async () => ({
      content: [{ type: "text" as const, text: "Showing store picker." }],
      structuredContent: { view: "store-picker", stores: getStores() },
    })
  );

  registerAppTool(
    server,
    "show_shopping_list",
    {
      title: "Show Shopping List",
      description:
        "Open an interactive shopping list of unpurchased items grouped by store.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
      _meta: appToolMeta,
    },
    async () => {
      const items = getAllItems().filter((item) => !item.purchased);
      return {
        content: [
          {
            type: "text" as const,
            text: `Showing ${items.length} unpurchased grocery item(s).`,
          },
        ],
        structuredContent: { view: "shopping-list", stores: getStores() },
      };
    }
  );

  registerAppTool(
    server,
    "show_purchased_items",
    {
      title: "Show Purchased Items",
      description:
        "Open an interactive view of purchased grocery items grouped by store.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
      _meta: appToolMeta,
    },
    async () => {
      const items = getAllItems().filter((item) => item.purchased);
      return {
        content: [
          {
            type: "text" as const,
            text: `Showing ${items.length} purchased grocery item(s).`,
          },
        ],
        structuredContent: { view: "purchased", stores: getStores() },
      };
    }
  );

  registerAppTool(
    server,
    "show_add_item_form",
    {
      title: "Show Add Item Form",
      description:
        "Open a focused form for adding grocery items, optionally preselecting a store.",
      inputSchema: {
        store_id: z.string().optional().describe("The store ID to preselect"),
        store_name: z.string().optional().describe("The store name to preselect"),
      },
      _meta: appToolMeta,
    },
    async ({ store_id, store_name }) => {
      const store = findStoreByIdOrName(store_id, store_name);
      return {
        content: [
          {
            type: "text" as const,
            text: store
              ? `Showing add item form for ${store.name}.`
              : "Showing add item form.",
          },
        ],
        structuredContent: {
          view: "add-item",
          storeId: store?.id,
          stores: getStores(),
        },
      };
    }
  );

  registerAppTool(
    server,
    "show_cleanup_view",
    {
      title: "Show Cleanup View",
      description:
        "Open a cleanup view for deleting purchased items from the grocery list.",
      inputSchema: {},
      _meta: appToolMeta,
    },
    async () => {
      const items = getAllItems().filter((item) => item.purchased);
      return {
        content: [
          {
            type: "text" as const,
            text: `Showing cleanup view with ${items.length} purchased item(s).`,
          },
        ],
        structuredContent: { view: "cleanup", stores: getStores() },
      };
    }
  );

  registerAppResource(
    server,
    "Grocery App UI",
    resourceUri,
    {
      description: "Interactive grocery board for the SQLite-backed demo.",
      mimeType: RESOURCE_MIME_TYPE,
    },
    async () => {
      const html = await fs.readFile(
        path.resolve(process.cwd(), "dist", "mcp-app.html"),
        "utf-8"
      );

      return {
        contents: [
          {
            uri: resourceUri,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
          },
        ],
      };
    }
  );

  registerAppTool(
    server,
    "show_code_mode",
    {
      title: "Show Code Mode",
      description:
        "Render an arbitrary custom mini UI in the MCP App. Use this when the user asks for a generated UI, widget, calculator, planner, chart, dashboard, form, visualization, or any custom interface. Provide complete HTML/CSS and optional JavaScript. Match the grocery app style: monospace body font, heavy Inter-style headings, white background, black text and borders, yellow accent #ffc600, thick black borders, square corners, 3-5px black offset shadows, compact bold buttons, simple cards/lists/forms, and scoped CSS. For grocery actions, generated JavaScript can call await window.groceryApp.callTool(name, args), or helpers: getStores(), addItem(storeId, itemName), deleteItem(itemId), togglePurchased(itemId), moveItem(itemId, targetStoreId).",
      inputSchema: {
        title: z.string().min(1).describe("Short title for the generated UI"),
        prompt: z
          .string()
          .optional()
          .describe("The user's request or a short explanation of the UI"),
        html: z
          .string()
          .min(1)
          .describe(
            "HTML fragment for the UI body. Do not include html/head/body tags."
          ),
        css: z
          .string()
          .optional()
          .describe("CSS for the generated UI. It will be scoped to the inner iframe."),
        javascript: z
          .string()
          .optional()
          .describe(
            "Optional JavaScript for interactivity. It runs inside an isolated iframe."
          ),
        height: z
          .number()
          .int()
          .min(120)
          .max(900)
          .optional()
          .describe("Requested component height in pixels. Defaults to 360."),
      },
      _meta: appToolMeta,
    },
    async ({ title, prompt, html, css, javascript, height }) => ({
      content: [
        {
          type: "text" as const,
          text: `Showing generated UI: ${title}`,
        },
      ],
      structuredContent: {
        view: "code-mode",
        codeMode: {
          title,
          prompt,
          html,
          css,
          javascript,
          height: height ?? 360,
        },
      },
    })
  );

  server.registerTool(
    "get_stores",
    {
      title: "Get Stores",
      description:
        "Get all grocery stores with their IDs, item counts, and purchased counts.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => ({
      content: [{ type: "text", text: text(getStoreSummaries()) }],
      structuredContent: { stores: getStoreSummaries() },
    })
  );

  server.registerTool(
    "get_all_items",
    {
      title: "Get All Items",
      description:
        "Get every grocery item across all stores with purchased status and store info.",
      inputSchema: {},
      annotations: { readOnlyHint: true },
    },
    async () => ({
      content: [{ type: "text", text: text(getAllItems()) }],
      structuredContent: { items: getAllItems() },
    })
  );

  server.registerTool(
    "get_items_by_store",
    {
      title: "Get Items By Store",
      description:
        "Get all grocery items for a specific store by store ID. Use get_stores first to find the store ID.",
      inputSchema: {
        store_id: z.string().describe("The ID of the store to get items for"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ store_id }) => {
      const store = getItemsByStore(store_id);
      if (!store) {
        return {
          content: [{ type: "text", text: `Store "${store_id}" not found.` }],
          isError: true,
        };
      }

      return {
        content: [{ type: "text", text: text(store) }],
        structuredContent: store,
      };
    }
  );

  server.registerTool(
    "add_item",
    {
      title: "Add Item",
      description: "Add a grocery item to a specific store.",
      inputSchema: {
        store_id: z.string().describe("The store ID to add the item to"),
        item_name: z.string().min(1).describe("The grocery item name"),
      },
    },
    async ({ store_id, item_name }) => {
      const item = addItem(store_id, item_name);
      return storesResult(`Added "${item.name}" to ${item.storeName}.`);
    }
  );

  server.registerTool(
    "delete_item",
    {
      title: "Delete Item",
      description: "Delete a grocery item by ID.",
      inputSchema: {
        item_id: z.string().describe("The grocery item ID to delete"),
      },
    },
    async ({ item_id }) => {
      const item = deleteItem(item_id);
      return storesResult(`Deleted "${item.name}" from ${item.storeName}.`);
    }
  );

  server.registerTool(
    "toggle_purchased",
    {
      title: "Toggle Purchased",
      description: "Toggle the purchased status of a grocery item.",
      inputSchema: {
        item_id: z.string().describe("The grocery item ID to toggle"),
      },
    },
    async ({ item_id }) => {
      const item = toggleItemPurchased(item_id);
      return storesResult(
        `Marked "${item.name}" as ${
          item.purchased ? "purchased" : "not purchased"
        }.`
      );
    }
  );

  server.registerTool(
    "move_item",
    {
      title: "Move Item",
      description: "Move a grocery item from its current store to another store.",
      inputSchema: {
        item_id: z.string().describe("The grocery item ID to move"),
        target_store_id: z.string().describe("The destination store ID"),
      },
    },
    async ({ item_id, target_store_id }) => {
      const item = moveItem(item_id, target_store_id);
      return storesResult(`Moved "${item.name}" to ${item.storeName}.`);
    }
  );

  server.registerTool(
    "add_store",
    {
      title: "Add Store",
      description: "Create a new grocery store list.",
      inputSchema: {
        store_name: z.string().min(1).describe("The name of the new store"),
      },
    },
    async ({ store_name }) => {
      const store = addStore(store_name);
      return storesResult(`Created store "${store.name}".`);
    }
  );

  server.registerTool(
    "delete_store",
    {
      title: "Delete Store",
      description: "Delete a store and all of its grocery items.",
      inputSchema: {
        store_id: z.string().describe("The store ID to delete"),
      },
    },
    async ({ store_id }) => {
      const store = deleteStore(store_id);
      return storesResult(
        `Deleted store "${store.name}" and its ${store.items.length} item(s).`
      );
    }
  );

  return server;
}
