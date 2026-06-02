import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import type {
  GroceryItem,
  GroceryItemWithStore,
  Store,
  StoreSummary,
} from "../src/types.js";

type StoreRow = {
  id: string;
  name: string;
  position: number;
};

type ItemRow = {
  id: string;
  store_id: string;
  name: string;
  purchased: 0 | 1;
  position: number;
};

type ItemWithStoreRow = ItemRow & {
  store_name: string;
};

const seedStores: Store[] = [
  {
    id: "store-costco",
    name: "Costco",
    items: [
      { id: "item-milk", name: "Milk", purchased: false },
      { id: "item-eggs", name: "Eggs", purchased: false },
      { id: "item-bread", name: "Bread", purchased: false },
    ],
  },
  {
    id: "store-whole-foods",
    name: "Whole Foods",
    items: [
      { id: "item-kale", name: "Kale", purchased: true },
      { id: "item-avocados", name: "Avocados", purchased: false },
    ],
  },
  {
    id: "store-walmart",
    name: "Walmart",
    items: [
      { id: "item-paper-towels", name: "Paper Towels", purchased: false },
      { id: "item-batteries", name: "Batteries", purchased: false },
    ],
  },
];

const insertStore = db.prepare(`
  INSERT INTO stores (id, name, position)
  VALUES (@id, @name, @position)
`);

const insertItem = db.prepare(`
  INSERT INTO items (id, store_id, name, purchased, position)
  VALUES (@id, @storeId, @name, @purchased, @position)
`);

function itemFromRow(row: ItemRow): GroceryItem {
  return {
    id: row.id,
    name: row.name,
    purchased: Boolean(row.purchased),
  };
}

function itemWithStoreFromRow(row: ItemWithStoreRow): GroceryItemWithStore {
  return {
    id: row.id,
    name: row.name,
    purchased: Boolean(row.purchased),
    storeId: row.store_id,
    storeName: row.store_name,
  };
}

export function seedDatabaseIfEmpty() {
  const count = db.prepare("SELECT COUNT(*) as count FROM stores").get() as {
    count: number;
  };

  if (count.count > 0) return;

  const seed = db.transaction(() => {
    seedStores.forEach((store, storeIndex) => {
      insertStore.run({
        id: store.id,
        name: store.name,
        position: storeIndex,
      });

      store.items.forEach((item, itemIndex) => {
        insertItem.run({
          id: item.id,
          storeId: store.id,
          name: item.name,
          purchased: item.purchased ? 1 : 0,
          position: itemIndex,
        });
      });
    });
  });

  seed();
}

export function getStores(): Store[] {
  const stores = db
    .prepare("SELECT id, name, position FROM stores ORDER BY position, name")
    .all() as StoreRow[];

  const items = db
    .prepare(
      "SELECT id, store_id, name, purchased, position FROM items ORDER BY position, name"
    )
    .all() as ItemRow[];

  const itemsByStore = new Map<string, GroceryItem[]>();
  for (const item of items) {
    const current = itemsByStore.get(item.store_id) ?? [];
    current.push(itemFromRow(item));
    itemsByStore.set(item.store_id, current);
  }

  return stores.map((store) => ({
    id: store.id,
    name: store.name,
    items: itemsByStore.get(store.id) ?? [],
  }));
}

export function getStoreSummaries(): StoreSummary[] {
  return getStores().map((store) => ({
    id: store.id,
    name: store.name,
    itemCount: store.items.length,
    purchasedCount: store.items.filter((item) => item.purchased).length,
  }));
}

export function getAllItems(): GroceryItemWithStore[] {
  const rows = db
    .prepare(
      `
        SELECT items.id, items.store_id, items.name, items.purchased, items.position,
          stores.name as store_name
        FROM items
        JOIN stores ON stores.id = items.store_id
        ORDER BY stores.position, items.position, items.name
      `
    )
    .all() as ItemWithStoreRow[];

  return rows.map(itemWithStoreFromRow);
}

export function getItemsByStore(storeId: string) {
  const store = findStore(storeId);
  if (!store) return undefined;

  return {
    storeId: store.id,
    storeName: store.name,
    items: store.items,
  };
}

export function findStore(storeId: string) {
  return getStores().find((store) => store.id === storeId);
}

export function findItem(itemId: string) {
  return getAllItems().find((item) => item.id === itemId);
}

function nextStorePosition() {
  const row = db.prepare("SELECT COALESCE(MAX(position), -1) + 1 as next FROM stores").get() as {
    next: number;
  };
  return row.next;
}

function nextItemPosition(storeId: string) {
  const row = db
    .prepare(
      "SELECT COALESCE(MAX(position), -1) + 1 as next FROM items WHERE store_id = ?"
    )
    .get(storeId) as { next: number };
  return row.next;
}

export function addStore(name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Store name is required.");

  const store = {
    id: randomUUID(),
    name: trimmed,
    position: nextStorePosition(),
  };

  insertStore.run(store);
  return findStore(store.id)!;
}

export function deleteStore(storeId: string) {
  const store = findStore(storeId);
  if (!store) throw new Error(`Store with id "${storeId}" not found.`);

  db.prepare("DELETE FROM stores WHERE id = ?").run(storeId);
  return store;
}

export function addItem(storeId: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Item name is required.");

  const store = findStore(storeId);
  if (!store) throw new Error(`Store with id "${storeId}" not found.`);

  const item = {
    id: randomUUID(),
    storeId,
    name: trimmed,
    purchased: 0,
    position: nextItemPosition(storeId),
  };

  insertItem.run(item);
  return findItem(item.id)!;
}

export function deleteItem(itemId: string) {
  const item = findItem(itemId);
  if (!item) throw new Error(`Item with id "${itemId}" not found.`);

  db.prepare("DELETE FROM items WHERE id = ?").run(itemId);
  return item;
}

export function setItemPurchased(itemId: string, purchased: boolean) {
  const item = findItem(itemId);
  if (!item) throw new Error(`Item with id "${itemId}" not found.`);

  db.prepare("UPDATE items SET purchased = ? WHERE id = ?").run(
    purchased ? 1 : 0,
    itemId
  );
  return findItem(itemId)!;
}

export function toggleItemPurchased(itemId: string) {
  const item = findItem(itemId);
  if (!item) throw new Error(`Item with id "${itemId}" not found.`);

  return setItemPurchased(itemId, !item.purchased);
}

export function moveItem(itemId: string, targetStoreId: string) {
  const item = findItem(itemId);
  if (!item) throw new Error(`Item with id "${itemId}" not found.`);

  const targetStore = findStore(targetStoreId);
  if (!targetStore) {
    throw new Error(`Store with id "${targetStoreId}" not found.`);
  }

  db.prepare("UPDATE items SET store_id = ?, position = ? WHERE id = ?").run(
    targetStoreId,
    nextItemPosition(targetStoreId),
    itemId
  );

  return findItem(itemId)!;
}

seedDatabaseIfEmpty();
