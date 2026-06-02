import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import "./App.css";
import * as api from "./api";
import { GroceryBoard } from "./GroceryBoard";
import { registerGenerativeUiTools } from "./generativeUi";
import type { Store } from "./types";

declare global {
  interface SubmitEvent {
    agentInvoked?: boolean;
    respondWith?(result: unknown): void;
  }
}

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface FormHTMLAttributes<T> {
    toolname?: string;
    tooldescription?: string;
    toolautosubmit?: boolean | "";
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface InputHTMLAttributes<T> {
    toolparamdescription?: string;
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface SelectHTMLAttributes<T> {
    toolparamdescription?: string;
  }
}

const REMOVE_DURATION = 300;

function findItem(stores: Store[], itemId: string) {
  for (const store of stores) {
    const item = store.items.find((candidate) => candidate.id === itemId);
    if (item) return { store, item };
  }
  return undefined;
}

function markItemRemoving(stores: Store[], itemId: string) {
  return stores.map((store) => ({
    ...store,
    items: store.items.map((item) =>
      item.id === itemId ? { ...item, removing: true } : item
    ),
  }));
}

export default function App() {
  const [stores, setStores] = useState<Store[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const storesRef = useRef(stores);

  useEffect(() => {
    storesRef.current = stores;
  }, [stores]);

  const refreshStores = useCallback(async () => {
    const result = await api.getStores();
    setStores(result.stores);
    setError(null);
    return result.stores;
  }, []);

  const runMutation = useCallback(
    async (mutation: () => Promise<{ stores: Store[] }>) => {
      try {
        const result = await mutation();
        setStores(result.stores);
        setError(null);
        return result.stores;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unknown error.";
        setError(message);
        throw err;
      }
    },
    []
  );

  useEffect(() => {
    // The initial database load is the external sync point for this component.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshStores()
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Unable to load stores.");
      })
      .finally(() => setLoading(false));
  }, [refreshStores]);

  const addItem = useCallback(
    (storeId: string, name: string) =>
      runMutation(() => api.addItem(storeId, name)),
    [runMutation]
  );

  const deleteItem = useCallback(
    async (itemId: string) => {
      setStores((current) => markItemRemoving(current, itemId));
      await new Promise((resolve) => setTimeout(resolve, REMOVE_DURATION));
      await runMutation(() => api.deleteItem(itemId));
    },
    [runMutation]
  );

  const togglePurchased = useCallback(
    (itemId: string, purchased: boolean) =>
      runMutation(() => api.setItemPurchased(itemId, purchased)),
    [runMutation]
  );

  const moveItem = useCallback(
    (itemId: string, targetStoreId: string) =>
      runMutation(() => api.moveItem(itemId, targetStoreId)),
    [runMutation]
  );

  const addStore = useCallback(
    (name: string) => runMutation(() => api.addStore(name)),
    [runMutation]
  );

  const deleteStore = useCallback(
    (storeId: string) => runMutation(() => api.deleteStore(storeId)),
    [runMutation]
  );

  useEffect(() => {
    const mc = navigator.modelContext;
    const controller = new AbortController();
    const opts = { signal: controller.signal };

    mc.registerTool(
      {
        name: "get_stores",
        description:
          "Get a list of all stores in the grocery list with their IDs and item counts.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        execute: async () => {
          const current = await refreshStores();
          const data = current.map((store) => ({
            id: store.id,
            name: store.name,
            itemCount: store.items.length,
            purchasedCount: store.items.filter((item) => item.purchased).length,
          }));
          return JSON.stringify(data, null, 2);
        },
      },
      opts
    );

    mc.registerTool(
      {
        name: "get_all_items",
        description:
          "Get every grocery item across all stores, including each item's ID, name, purchased status, and which store it belongs to.",
        inputSchema: { type: "object", properties: {} },
        annotations: { readOnlyHint: true },
        execute: async () => {
          const current = await refreshStores();
          const data = current.flatMap((store) =>
            store.items.map((item) => ({
              id: item.id,
              name: item.name,
              purchased: item.purchased,
              storeId: store.id,
              storeName: store.name,
            }))
          );
          return JSON.stringify(data, null, 2);
        },
      },
      opts
    );

    mc.registerTool(
      {
        name: "get_items_by_store",
        description:
          "Get all grocery items for a specific store by store ID. Use get_stores first to find the store ID.",
        inputSchema: {
          type: "object",
          properties: {
            store_id: {
              type: "string",
              description: "The ID of the store to get items for",
            },
          },
          required: ["store_id"],
        },
        annotations: { readOnlyHint: true },
        execute: async (args: Record<string, unknown>) => {
          const current = await refreshStores();
          const store = current.find((candidate) => candidate.id === args.store_id);
          if (!store) {
            return `Error: Store with id "${String(args.store_id)}" not found.`;
          }

          return JSON.stringify(
            {
              storeId: store.id,
              storeName: store.name,
              items: store.items.map((item) => ({
                id: item.id,
                name: item.name,
                purchased: item.purchased,
              })),
            },
            null,
            2
          );
        },
      },
      opts
    );

    registerGenerativeUiTools(mc, opts);

    return () => {
      controller.abort();
    };
  }, [refreshStores]);

  async function respondToAgent(
    native: SubmitEvent,
    action: () => Promise<string>
  ) {
    try {
      const message = await action();
      if (native.agentInvoked) native.respondWith?.(message);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unknown error.";
      if (native.agentInvoked) native.respondWith?.(`Error: ${message}`);
    }
  }

  function handleToolAddItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const native = e.nativeEvent as SubmitEvent;
    const fd = new FormData(e.currentTarget);
    const storeId = fd.get("store_id") as string;
    const name = (fd.get("item_name") as string)?.trim();

    void respondToAgent(native, async () => {
      if (!storeId || !name) return "Error: store_id and item_name are required.";
      const store = storesRef.current.find((candidate) => candidate.id === storeId);
      if (!store) return `Error: Store with id "${storeId}" not found.`;
      await addItem(storeId, name);
      return `Added "${name}" to ${store.name}.`;
    });
  }

  function handleToolDeleteItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const native = e.nativeEvent as SubmitEvent;
    const fd = new FormData(e.currentTarget);
    const itemId = fd.get("item_id") as string;

    void respondToAgent(native, async () => {
      const found = findItem(storesRef.current, itemId);
      if (!found) return `Error: Item with id "${itemId}" not found.`;
      await deleteItem(itemId);
      return `Deleted "${found.item.name}" from ${found.store.name}.`;
    });
  }

  function handleToolTogglePurchased(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const native = e.nativeEvent as SubmitEvent;
    const fd = new FormData(e.currentTarget);
    const itemId = fd.get("item_id") as string;

    void respondToAgent(native, async () => {
      const found = findItem(storesRef.current, itemId);
      if (!found) return `Error: Item with id "${itemId}" not found.`;
      const purchased = !found.item.purchased;
      await togglePurchased(itemId, purchased);
      return `Marked "${found.item.name}" as ${
        purchased ? "purchased" : "not purchased"
      }.`;
    });
  }

  function handleToolMoveItem(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const native = e.nativeEvent as SubmitEvent;
    const fd = new FormData(e.currentTarget);
    const itemId = fd.get("item_id") as string;
    const targetStoreId = fd.get("target_store_id") as string;

    void respondToAgent(native, async () => {
      const found = findItem(storesRef.current, itemId);
      const targetStore = storesRef.current.find(
        (candidate) => candidate.id === targetStoreId
      );
      if (!found || !targetStore) return "Error: Item or target store not found.";
      await moveItem(itemId, targetStoreId);
      return `Moved "${found.item.name}" from ${found.store.name} to ${targetStore.name}.`;
    });
  }

  function handleToolAddStore(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const native = e.nativeEvent as SubmitEvent;
    const fd = new FormData(e.currentTarget);
    const name = (fd.get("store_name") as string)?.trim();

    void respondToAgent(native, async () => {
      if (!name) return "Error: store_name is required.";
      await addStore(name);
      return `Created store "${name}".`;
    });
  }

  function handleToolDeleteStore(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const native = e.nativeEvent as SubmitEvent;
    const fd = new FormData(e.currentTarget);
    const storeId = fd.get("store_id") as string;

    void respondToAgent(native, async () => {
      const store = storesRef.current.find((candidate) => candidate.id === storeId);
      if (!store) return `Error: Store with id "${storeId}" not found.`;
      await deleteStore(storeId);
      return `Deleted store "${store.name}" and its ${store.items.length} item(s).`;
    });
  }

  const allItems = stores.flatMap((store) =>
    store.items.map((item) => ({
      ...item,
      storeName: store.name,
      storeId: store.id,
    }))
  );

  return (
    <>
      <header className="app-header">
        <h1>Grocery List</h1>
        <p className="subtitle">
          {loading
            ? "Loading groceries from SQLite..."
            : `${allItems.length} item${allItems.length !== 1 ? "s" : ""} across ${
                stores.length
              } store${stores.length !== 1 ? "s" : ""} | ${
                allItems.filter((item) => item.purchased).length
              } purchased`}
        </p>
        {error && <p className="error-message">{error}</p>}
      </header>

      <GroceryBoard
        stores={stores}
        disabled={loading}
        onAddItem={addItem}
        onDeleteItem={deleteItem}
        onTogglePurchased={togglePurchased}
        onMoveItem={moveItem}
      />

      <div className="webmcp-tools" aria-hidden="true">
        <form
          toolname="add_item"
          tooldescription="Add a grocery item to a specific store's shopping list. Returns confirmation with the item name and store."
          toolautosubmit=""
          onSubmit={handleToolAddItem}
        >
          <label htmlFor="tool-add-store">Store</label>
          <select
            name="store_id"
            id="tool-add-store"
            required
            toolparamdescription="The store to add the item to. Choose from the available stores."
          >
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
          <label htmlFor="tool-add-name">Item name</label>
          <input
            type="text"
            name="item_name"
            id="tool-add-name"
            required
            toolparamdescription="The name of the grocery item to add, e.g. 'Milk', 'Bananas', 'Chicken Breast'"
          />
          <button type="submit">Add Item</button>
        </form>

        <form
          toolname="delete_item"
          tooldescription="Remove a grocery item from any store by its ID. Use the get_all_items or get_items_by_store tool first to find the item ID."
          toolautosubmit=""
          onSubmit={handleToolDeleteItem}
        >
          <label htmlFor="tool-delete-id">Item ID</label>
          <input
            type="text"
            name="item_id"
            id="tool-delete-id"
            required
            toolparamdescription="The unique ID of the grocery item to delete"
          />
          <button type="submit">Delete Item</button>
        </form>

        <form
          toolname="toggle_purchased"
          tooldescription="Toggle the purchased status of a grocery item. Use the get_all_items or get_items_by_store tool first to find the item ID and its current status."
          toolautosubmit=""
          onSubmit={handleToolTogglePurchased}
        >
          <label htmlFor="tool-toggle-id">Item ID</label>
          <input
            type="text"
            name="item_id"
            id="tool-toggle-id"
            required
            toolparamdescription="The unique ID of the grocery item to mark as purchased or not purchased"
          />
          <button type="submit">Toggle Purchased</button>
        </form>

        <form
          toolname="move_item"
          tooldescription="Move a grocery item from one store to another. Use the get_all_items or get_items_by_store tool first to find the item ID."
          toolautosubmit=""
          onSubmit={handleToolMoveItem}
        >
          <label htmlFor="tool-move-id">Item ID</label>
          <input
            type="text"
            name="item_id"
            id="tool-move-id"
            required
            toolparamdescription="The unique ID of the grocery item to move"
          />
          <label htmlFor="tool-move-target">Target store</label>
          <select
            name="target_store_id"
            id="tool-move-target"
            required
            toolparamdescription="The store to move the item to"
          >
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
          <button type="submit">Move Item</button>
        </form>

        <form
          toolname="add_store"
          tooldescription="Create a new store column in the grocery list. The store starts with an empty item list."
          toolautosubmit=""
          onSubmit={handleToolAddStore}
        >
          <label htmlFor="tool-add-store-name">Store name</label>
          <input
            type="text"
            name="store_name"
            id="tool-add-store-name"
            required
            toolparamdescription="The name of the new store, e.g. 'Trader Joe''s', 'Target', 'Costco'"
          />
          <button type="submit">Add Store</button>
        </form>

        <form
          toolname="delete_store"
          tooldescription="Delete a store column and all of its grocery items."
          toolautosubmit=""
          onSubmit={handleToolDeleteStore}
        >
          <label htmlFor="tool-delete-store">Store</label>
          <select
            name="store_id"
            id="tool-delete-store"
            required
            toolparamdescription="The store to delete along with all its items"
          >
            {stores.map((store) => (
              <option key={store.id} value={store.id}>
                {store.name}
              </option>
            ))}
          </select>
          <button type="submit">Delete Store</button>
        </form>
      </div>
    </>
  );
}
