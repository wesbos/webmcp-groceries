import type { GroceryItemWithStore, Store, StoreSummary } from "./types";

type StoresResponse = {
  stores: Store[];
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
    ...init,
  });

  const data = (await response.json().catch(() => ({}))) as
    | T
    | { error?: string };

  if (!response.ok) {
    throw new Error(
      data &&
        typeof data === "object" &&
        "error" in data &&
        typeof data.error === "string"
        ? data.error
        : `Request failed: ${path}`
    );
  }

  return data as T;
}

export async function getStores() {
  return request<StoresResponse>("/api/stores");
}

export async function getStoreSummaries() {
  return request<{ stores: StoreSummary[] }>("/api/stores/summary");
}

export async function getAllItems() {
  return request<{ items: GroceryItemWithStore[] }>("/api/items");
}

export async function getItemsByStore(storeId: string) {
  return request<{
    storeId: string;
    storeName: string;
    items: Store["items"];
  }>(`/api/stores/${encodeURIComponent(storeId)}/items`);
}

export async function addStore(name: string) {
  return request<StoresResponse>("/api/stores", {
    method: "POST",
    body: JSON.stringify({ name }),
  });
}

export async function deleteStore(storeId: string) {
  return request<StoresResponse>(`/api/stores/${encodeURIComponent(storeId)}`, {
    method: "DELETE",
  });
}

export async function addItem(storeId: string, name: string) {
  return request<StoresResponse>(
    `/api/stores/${encodeURIComponent(storeId)}/items`,
    {
      method: "POST",
      body: JSON.stringify({ name }),
    }
  );
}

export async function deleteItem(itemId: string) {
  return request<StoresResponse>(`/api/items/${encodeURIComponent(itemId)}`, {
    method: "DELETE",
  });
}

export async function setItemPurchased(itemId: string, purchased?: boolean) {
  return request<StoresResponse>(
    `/api/items/${encodeURIComponent(itemId)}/purchased`,
    {
      method: "PATCH",
      body: JSON.stringify({ purchased }),
    }
  );
}

export async function moveItem(itemId: string, targetStoreId: string) {
  return request<StoresResponse>(`/api/items/${encodeURIComponent(itemId)}/store`, {
    method: "PATCH",
    body: JSON.stringify({ targetStoreId }),
  });
}
