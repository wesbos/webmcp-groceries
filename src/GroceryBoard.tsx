import type { DragEvent, FormEvent } from "react";
import type { Store } from "./types";

type GroceryBoardProps = {
  stores: Store[];
  disabled?: boolean;
  onAddItem: (storeId: string, name: string) => void | Promise<unknown>;
  onDeleteItem: (itemId: string) => void | Promise<unknown>;
  onTogglePurchased: (
    itemId: string,
    purchased: boolean
  ) => void | Promise<unknown>;
  onMoveItem: (itemId: string, targetStoreId: string) => void | Promise<unknown>;
};

export function GroceryBoard({
  stores,
  disabled = false,
  onAddItem,
  onDeleteItem,
  onTogglePurchased,
  onMoveItem,
}: GroceryBoardProps) {
  function handleDragStart(e: DragEvent, itemId: string) {
    e.dataTransfer.setData("text/plain", itemId);
    e.dataTransfer.effectAllowed = "move";
  }

  function handleDragOver(e: DragEvent) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  }

  function handleDrop(e: DragEvent, targetStoreId: string) {
    e.preventDefault();
    const itemId = e.dataTransfer.getData("text/plain");
    if (itemId) void onMoveItem(itemId, targetStoreId);
  }

  function handleAddItem(e: FormEvent<HTMLFormElement>, storeId: string) {
    e.preventDefault();
    const form = e.currentTarget;
    const input = form.elements.namedItem("item_name") as HTMLInputElement;
    const name = input.value.trim();
    if (!name) return;

    void Promise.resolve(onAddItem(storeId, name)).then(() => {
      input.value = "";
      input.focus();
    });
  }

  return (
    <main className="board">
      {stores.map((store) => (
        <section
          key={store.id}
          className="store-column"
          data-store-id={store.id}
          data-store-name={store.name}
          onDragOver={handleDragOver}
          onDrop={(e) => handleDrop(e, store.id)}
        >
          <div className="store-header">
            <h2>{store.name}</h2>
            <span className="item-count">
              {store.items.filter((item) => item.purchased).length}/
              {store.items.length}
            </span>
          </div>

          <ul className="item-list">
            {store.items.map((item) => (
              <li
                key={item.id}
                className={`item${item.purchased ? " purchased" : ""}${
                  item.removing ? " removing" : ""
                }`}
                data-item-id={item.id}
                data-store-id={store.id}
                draggable={!disabled}
                onDragStart={(e) => handleDragStart(e, item.id)}
              >
                <label className="item-label">
                  <input
                    type="checkbox"
                    checked={item.purchased}
                    disabled={disabled}
                    onChange={(e) =>
                      void onTogglePurchased(item.id, e.currentTarget.checked)
                    }
                  />
                  <span className="item-name">{item.name}</span>
                </label>
                <button
                  className="delete-btn"
                  disabled={disabled}
                  onClick={() => void onDeleteItem(item.id)}
                  aria-label={`Delete ${item.name}`}
                >
                  &times;
                </button>
              </li>
            ))}
            {store.items.length === 0 && (
              <li className="empty-state">No items yet</li>
            )}
          </ul>

          <form
            className="add-item-form"
            onSubmit={(e) => handleAddItem(e, store.id)}
          >
            <input
              type="text"
              name="item_name"
              placeholder="Add item..."
              autoComplete="off"
              disabled={disabled}
            />
            <button type="submit" disabled={disabled}>
              +
            </button>
          </form>
        </section>
      ))}
    </main>
  );
}
