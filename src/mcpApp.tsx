import {
  App as McpAppClient,
  applyDocumentTheme,
  applyHostFonts,
  applyHostStyleVariables,
} from "@modelcontextprotocol/ext-apps";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./App.css";
import { GroceryBoard } from "./GroceryBoard";
import type { Store } from "./types";

document.documentElement.classList.add("mcp-embed");

type ViewMode =
  | "board"
  | "store"
  | "store-picker"
  | "shopping-list"
  | "purchased"
  | "add-item"
  | "cleanup";

type ToolResultWithStores = {
  structuredContent?: {
    view?: ViewMode;
    stores?: Store[];
    storeId?: string;
  };
  content?: Array<{ type: string; text?: string }>;
  isError?: boolean;
};

const appClient = new McpAppClient(
  { name: "Grocery MCP App", version: "1.0.0" },
  {},
  { autoResize: true }
);

function storesFromResult(result: ToolResultWithStores) {
  if (result.structuredContent?.stores) return result.structuredContent.stores;

  const text = result.content?.find((item) => item.type === "text")?.text;
  if (!text) return undefined;

  try {
    const parsed = JSON.parse(text) as { stores?: Store[] } | Store[];
    return Array.isArray(parsed) ? parsed : parsed.stores;
  } catch {
    return undefined;
  }
}

export function McpGroceryView() {
  const [stores, setStores] = useState<Store[]>([]);
  const [view, setView] = useState<ViewMode>("board");
  const [selectedStoreId, setSelectedStoreId] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const connectedRef = useRef(false);
  const receivedToolResultRef = useRef(false);

  const callTool = useCallback(
    async (name: string, args: Record<string, unknown> = {}) => {
      setBusy(true);
      setError(null);
      try {
        const result = (await appClient.callServerTool({
          name,
          arguments: args,
        })) as ToolResultWithStores;

        if (result.isError) {
          const message =
            result.content?.find((item) => item.type === "text")?.text ??
            `Tool "${name}" failed.`;
          throw new Error(message);
        }

        const nextView = result.structuredContent?.view;
        const nextStoreId = result.structuredContent?.storeId;
        const nextStores = storesFromResult(result);
        if (nextView) setView(nextView);
        if (nextStoreId !== undefined) setSelectedStoreId(nextStoreId);
        if (nextStores) setStores(nextStores);
        return result;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error.";
        setError(message);
        throw err;
      } finally {
        setBusy(false);
      }
    },
    []
  );

  useEffect(() => {
    if (connectedRef.current) return;
    connectedRef.current = true;

    appClient.ontoolresult = (result) => {
      receivedToolResultRef.current = true;
      const typedResult = result as ToolResultWithStores;
      const nextStores = storesFromResult(typedResult);
      if (typedResult.structuredContent?.view) {
        setView(typedResult.structuredContent.view);
      }
      if (typedResult.structuredContent?.storeId !== undefined) {
        setSelectedStoreId(typedResult.structuredContent.storeId);
      }
      if (nextStores) setStores(nextStores);
    };

    appClient.onhostcontextchanged = (ctx) => {
      if (ctx.theme) applyDocumentTheme(ctx.theme);
      if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables);
      if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
      if (ctx.safeAreaInsets) {
        const { top, right, bottom, left } = ctx.safeAreaInsets;
        document.body.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
      }
    };

    appClient.onteardown = async () => ({});

    void appClient
      .connect()
      .then(() => {
        setConnected(true);
        window.setTimeout(() => {
          if (!receivedToolResultRef.current) {
            void callTool("show_grocery_app");
          }
        }, 500);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Unable to connect.");
      });
  }, [callTool]);

  async function handleAddStore(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const input = form.elements.namedItem("store_name") as HTMLInputElement;
    const name = input.value.trim();
    if (!name) return;

    await callTool("add_store", { store_name: name });
    input.value = "";
  }

  async function handleAddFocusedItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const storeSelect = form.elements.namedItem("store_id") as HTMLSelectElement;
    const itemInput = form.elements.namedItem("item_name") as HTMLInputElement;
    const storeId = storeSelect.value;
    const name = itemInput.value.trim();
    if (!storeId || !name) return;

    await callTool("add_item", { store_id: storeId, item_name: name });
    setSelectedStoreId(storeId);
    itemInput.value = "";
    itemInput.focus();
  }

  async function clearPurchased() {
    const purchasedItems = stores.flatMap((store) =>
      store.items
        .filter((item) => item.purchased)
        .map((item) => ({ ...item, storeId: store.id }))
    );

    for (const item of purchasedItems) {
      await callTool("delete_item", { item_id: item.id });
    }
  }

  const allItems = stores.flatMap((store) => store.items);
  const selectedStore = selectedStoreId
    ? stores.find((store) => store.id === selectedStoreId)
    : undefined;
  const isFullAppView = view === "board";

  useEffect(() => {
    document.documentElement.dataset.mcpView = view;
  }, [view]);

  return (
    <>
      {isFullAppView && (
        <>
          <header className="app-header mcp-app-header">
            <h1>Grocery List</h1>
            <p className="subtitle">
              {connected
                ? `${allItems.length} item${
                    allItems.length !== 1 ? "s" : ""
                  } across ${stores.length} store${
                    stores.length !== 1 ? "s" : ""
                  }`
                : "Connecting to MCP host..."}
            </p>
            {error && <p className="error-message">{error}</p>}
          </header>

          <section className="mcp-app-controls">
            <button
              className="refresh-btn"
              type="button"
              disabled={busy || !connected}
              onClick={() => void callTool("show_grocery_app")}
            >
              Board
            </button>
            <button
              className="refresh-btn"
              type="button"
              disabled={busy || !connected}
              onClick={() => void callTool("show_store_picker")}
            >
              Stores
            </button>
            <button
              className="refresh-btn"
              type="button"
              disabled={busy || !connected}
              onClick={() => void callTool("show_shopping_list")}
            >
              Shopping List
            </button>
            <button
              className="refresh-btn"
              type="button"
              disabled={busy || !connected}
              onClick={() => void callTool("show_purchased_items")}
            >
              Purchased
            </button>
            <button
              className="refresh-btn"
              type="button"
              disabled={busy || !connected}
              onClick={() => void callTool("show_cleanup_view")}
            >
              Cleanup
            </button>
            <form className="add-item-form" onSubmit={handleAddStore}>
              <input
                type="text"
                name="store_name"
                placeholder="Add store..."
                autoComplete="off"
                disabled={busy || !connected}
              />
              <button type="submit" disabled={busy || !connected}>
                +
              </button>
            </form>
            <button
              className="refresh-btn"
              type="button"
              disabled={busy || !connected}
              onClick={() => void callTool("show_grocery_app")}
            >
              Refresh
            </button>
          </section>
        </>
      )}

      {!isFullAppView && error && <p className="error-message">{error}</p>}

      {view === "store-picker" ? (
        <StorePicker
          stores={stores}
          disabled={busy || !connected}
          onShowStore={(storeId) => callTool("show_store", { store_id: storeId })}
        />
      ) : view === "shopping-list" ? (
        <GroupedItemsView
          stores={stores}
          mode="shopping-list"
          disabled={busy || !connected}
          onTogglePurchased={(itemId) =>
            callTool("toggle_purchased", { item_id: itemId })
          }
          onDeleteItem={(itemId) => callTool("delete_item", { item_id: itemId })}
        />
      ) : view === "purchased" || view === "cleanup" ? (
        <GroupedItemsView
          stores={stores}
          mode={view}
          disabled={busy || !connected}
          onTogglePurchased={(itemId) =>
            callTool("toggle_purchased", { item_id: itemId })
          }
          onDeleteItem={(itemId) => callTool("delete_item", { item_id: itemId })}
          onClearPurchased={clearPurchased}
        />
      ) : view === "add-item" ? (
        <FocusedAddItemForm
          stores={stores}
          selectedStoreId={selectedStoreId}
          disabled={busy || !connected}
          onSubmit={handleAddFocusedItem}
        />
      ) : (
        <>
          <GroceryBoard
            stores={view === "store" && selectedStore ? [selectedStore] : stores}
            disabled={busy || !connected}
            onAddItem={(storeId, name) =>
              callTool("add_item", { store_id: storeId, item_name: name })
            }
            onDeleteItem={(itemId) => callTool("delete_item", { item_id: itemId })}
            onTogglePurchased={(itemId) =>
              callTool("toggle_purchased", { item_id: itemId })
            }
            onMoveItem={(itemId, targetStoreId) =>
              callTool("move_item", {
                item_id: itemId,
                target_store_id: targetStoreId,
              })
            }
          />

          {isFullAppView && (
            <section className="mcp-store-actions" aria-label="Store actions">
              {stores.map((store) => (
                  <button
                    key={store.id}
                    type="button"
                    disabled={busy || !connected}
                    onClick={() =>
                      void callTool("delete_store", { store_id: store.id })
                    }
                  >
                    Delete {store.name}
                  </button>
                ))}
            </section>
          )}
        </>
      )}
    </>
  );
}

function StorePicker({
  stores,
  disabled,
  onShowStore,
}: {
  stores: Store[];
  disabled: boolean;
  onShowStore: (storeId: string) => void | Promise<unknown>;
}) {
  return (
    <section className="mcp-card-grid">
      {stores.map((store) => {
        const purchasedCount = store.items.filter((item) => item.purchased).length;
        return (
          <article key={store.id} className="mcp-card">
            <h2>{store.name}</h2>
            <p>
              {store.items.length} item{store.items.length !== 1 ? "s" : ""},{" "}
              {purchasedCount} purchased
            </p>
            <code>{store.id}</code>
            <button
              className="refresh-btn"
              type="button"
              disabled={disabled}
              onClick={() => void onShowStore(store.id)}
            >
              Open Store
            </button>
          </article>
        );
      })}
    </section>
  );
}

function GroupedItemsView({
  stores,
  mode,
  disabled,
  onTogglePurchased,
  onDeleteItem,
  onClearPurchased,
}: {
  stores: Store[];
  mode: "shopping-list" | "purchased" | "cleanup";
  disabled: boolean;
  onTogglePurchased: (itemId: string) => void | Promise<unknown>;
  onDeleteItem: (itemId: string) => void | Promise<unknown>;
  onClearPurchased?: () => void | Promise<unknown>;
}) {
  const showPurchased = mode !== "shopping-list";
  const filteredStores = stores
    .map((store) => ({
      ...store,
      items: store.items.filter((item) => item.purchased === showPurchased),
    }))
    .filter((store) => store.items.length > 0);
  const title =
    mode === "shopping-list"
      ? "Unpurchased Items"
      : mode === "cleanup"
        ? "Cleanup Purchased Items"
        : "Purchased Items";

  return (
    <section className="mcp-list-view">
      <div className="mcp-list-view-header">
        <h2>{title}</h2>
        {mode === "cleanup" && (
          <button
            className="refresh-btn"
            type="button"
            disabled={disabled || filteredStores.length === 0}
            onClick={() => void onClearPurchased?.()}
          >
            Clear All Purchased
          </button>
        )}
      </div>
      {filteredStores.length === 0 ? (
        <p className="empty-state">Nothing to show here.</p>
      ) : (
        filteredStores.map((store) => (
          <article key={store.id} className="mcp-group">
            <h3>{store.name}</h3>
            <ul>
              {store.items.map((item) => (
                <li key={item.id}>
                  <span>{item.name}</span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void onTogglePurchased(item.id)}
                  >
                    {item.purchased ? "Mark Unpurchased" : "Mark Purchased"}
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void onDeleteItem(item.id)}
                  >
                    Delete
                  </button>
                </li>
              ))}
            </ul>
          </article>
        ))
      )}
    </section>
  );
}

function FocusedAddItemForm({
  stores,
  selectedStoreId,
  disabled,
  onSubmit,
}: {
  stores: Store[];
  selectedStoreId?: string;
  disabled: boolean;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void | Promise<unknown>;
}) {
  return (
    <section className="mcp-focused-form">
      <h2>Add Grocery Item</h2>
      <form className="add-item-form" onSubmit={(e) => void onSubmit(e)}>
        <select name="store_id" defaultValue={selectedStoreId} disabled={disabled}>
          {stores.map((store) => (
            <option key={store.id} value={store.id}>
              {store.name}
            </option>
          ))}
        </select>
        <input
          type="text"
          name="item_name"
          placeholder="Item name..."
          autoComplete="off"
          disabled={disabled}
        />
        <button type="submit" disabled={disabled}>
          Add
        </button>
      </form>
    </section>
  );
}

createRoot(document.getElementById("root")!).render(<McpGroceryView />);
